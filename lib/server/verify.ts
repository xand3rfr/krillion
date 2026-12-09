// Checks answers that aren't on a prompt's list: Wikipedia confirms the thing
// exists, Workers AI judges whether it fits the prompt, and Wikipedia page
// views set the rarity. Verdicts are cached in D1 so they stay consistent.
import type { TierId } from "../game/tiers";
import type { BankPrompt } from "./bank";
import { looseKey, normalize } from "./match";
import type { D1 } from "./rooms";

export type AI = { run(model: string, input: unknown): Promise<{ response?: string }> };
export type Verdict = { tier: TierId; answer: string } | null;

const UA = { "User-Agent": "KrillionGame/1.0 (word game answer check)" };
const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

let tableReady = false;
async function table(db: D1) {
  if (tableReady) return;
  await db.exec("CREATE TABLE IF NOT EXISTS verified (key TEXT PRIMARY KEY, tier TEXT, answer TEXT, created INTEGER NOT NULL);");
  await db.exec("CREATE TABLE IF NOT EXISTS verify_errors (key TEXT, msg TEXT, created INTEGER);");
  tableReady = true;
}

/** Monthly Wikipedia readers → rarity. Unlisted answers are never the "obvious" tiers. */
function tierForViews(views: number): TierId {
  if (views >= 100_000) return "schooler";
  if (views >= 20_000) return "rare";
  if (views >= 3_000) return "deepcut";
  return "krillion";
}

async function wikiLookup(answer: string, hint: string) {
  const q = new URL("https://en.wikipedia.org/w/api.php");
  for (const [k, v] of Object.entries({
    action: "query",
    generator: "search",
    gsrsearch: `${answer} ${hint}`,
    gsrlimit: "3",
    prop: "extracts",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
    redirects: "1",
    format: "json",
    origin: "*",
  }))
    q.searchParams.set(k, v);
  const r = await fetch(q, { headers: UA });
  if (!r.ok) return null;
  const d = (await r.json()) as { query?: { pages?: Record<string, { title: string; index: number; extract?: string }> } };
  const pages = Object.values(d.query?.pages ?? {}).sort((a, b) => a.index - b.index);
  return pages.length ? pages : null;
}

async function monthlyViews(title: string): Promise<number> {
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "") + "00";
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title.replace(/ /g, "_"))}/monthly/${fmt(start)}/${fmt(end)}`;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) return 0;
  const d = (await r.json()) as { items?: { views: number }[] };
  return d.items?.reduce((a, i) => a + i.views, 0) ?? 0;
}

async function judge(ai: AI, prompt: string, answer: string, pages: { title: string; extract?: string }[]) {
  const context = pages.map((p) => `- ${p.title}: ${(p.extract ?? "").slice(0, 300)}`).join("\n");
  const res = await ai.run(MODEL, {
    messages: [
      {
        role: "system",
        content:
          "You check answers for a trivia game. The player must name ONE thing that fits the prompt exactly. Be strict: wrong category, made-up things, or loose associations are NO. Reply with YES or NO, then the best matching Wikipedia title from the list on the same line, like: YES | Title",
      },
      { role: "user", content: `Prompt: ${prompt}\nPlayer's answer: ${answer}\nWikipedia results:\n${context}` },
    ],
    max_tokens: 30,
    temperature: 0,
  });
  const text = (res.response ?? "").trim();
  if (!/^yes\b/i.test(text)) return null;
  const title = text.split("|")[1]?.trim();
  return pages.find((p) => p.title === title) ?? pages[0];
}

export async function verifyAnswer(prompt: BankPrompt, answer: string, ai: AI | undefined, db: D1 | undefined): Promise<Verdict> {
  if (!ai) return null;
  const n = normalize(answer);
  if (n.length < 2 || n.length > 60) return null;
  const key = `${prompt.id}:${looseKey(n)}`;
  if (db) {
    await table(db);
    const hit = await db.prepare("SELECT tier, answer FROM verified WHERE key = ?").bind(key).first<{ tier: string | null; answer: string }>();
    if (hit) return hit.tier ? { tier: hit.tier as TierId, answer: hit.answer } : null;
  }
  let verdict: Verdict = null;
  try {
    const hint = prompt.text.replace(/^name (a|an|the)\s+/i, "").replace(/\(.*?\)/g, "");
    const pages = await wikiLookup(answer, hint);
    if (pages) {
      const page = await judge(ai, prompt.text, answer, pages);
      if (page) {
        const pretty = answer.trim().replace(/\s+/g, " ");
        const display = normalize(page.title).includes(n) ? page.title.replace(/\s*\(.*\)$/, "") : pretty;
        verdict = { tier: tierForViews(await monthlyViews(page.title)), answer: display };
      }
    }
  } catch (e) {
    // a network hiccup isn't a verdict; don't cache it, but note why
    if (db) await db.prepare("INSERT INTO verify_errors (key, msg, created) VALUES (?, ?, ?)").bind(key, String(e).slice(0, 500), Date.now()).run().catch(() => {});
    return null;
  }
  if (db) {
    await db
      .prepare("INSERT OR REPLACE INTO verified (key, tier, answer, created) VALUES (?, ?, ?, ?)")
      .bind(key, verdict?.tier ?? null, verdict?.answer ?? answer, Date.now())
      .run();
  }
  return verdict;
}
