// Relative imports: this file is also bundled by Cloudflare Pages Functions.
import geography from "../../data/prompts/geography.json";
import everyday from "../../data/prompts/everyday.json";
import popculture from "../../data/prompts/popculture.json";
import nature from "../../data/prompts/nature.json";
import geography2 from "../../data/prompts/geography-2.json";
import everyday2 from "../../data/prompts/everyday-2.json";
import popculture2 from "../../data/prompts/popculture-2.json";
import nature2 from "../../data/prompts/nature-2.json";
import extra from "../../data/prompts/extra.json";
import sportsPack from "../../data/packs/sports.json";
import type { CategoryId } from "../game/categories";
import { ROUNDS_PER_DAY, isTierId, type TierId } from "../game/tiers";
import { editDistance, looseKey, normalize, typoBudget } from "./match";

type RawAnswer = { a: string; t: string; alias?: string[] };
type RawPrompt = { id: string; text: string; answers: RawAnswer[] };
/** Compact form: answers listed per tier, aliases joined with "|". */
type CompactPrompt = { id: string; text: string; category: string; tiers: Record<string, string[]> };

function expand(c: CompactPrompt): RawPrompt {
  const answers: RawAnswer[] = [];
  for (const [t, list] of Object.entries(c.tiers))
    for (const entry of list) {
      const [a, ...alias] = entry.split("|");
      answers.push({ a, t, alias });
    }
  return { id: c.id, text: c.text, answers };
}

export type BankAnswer = { answer: string; tier: TierId };
export type BankPrompt = {
  id: string;
  text: string;
  category: Exclude<CategoryId, "mixed"> | "pack";
  answers: BankAnswer[];
  exact: Map<string, BankAnswer>;
  loose: Map<string, BankAnswer>;
  /** loose key per answer/alias, for fuzzy search */
  keys: { key: string; answer: BankAnswer }[];
};

function build(raw: RawPrompt, category: BankPrompt["category"]): BankPrompt {
  const answers: BankAnswer[] = [];
  const exact = new Map<string, BankAnswer>();
  const loose = new Map<string, BankAnswer>();
  const keys: BankPrompt["keys"] = [];
  for (const r of raw.answers) {
    if (!isTierId(r.t)) continue;
    const entry = { answer: r.a, tier: r.t };
    answers.push(entry);
    for (const form of [r.a, ...(r.alias ?? [])]) {
      const n = normalize(form);
      if (!n) continue;
      if (!exact.has(n)) exact.set(n, entry);
      const l = looseKey(n);
      if (!loose.has(l)) {
        loose.set(l, entry);
        keys.push({ key: l, answer: entry });
      }
    }
  }
  return { id: raw.id, text: raw.text, category, answers, exact, loose, keys };
}

const SOURCES: [BankPrompt["category"], unknown][] = [
  ["geography", geography],
  ["everyday", everyday],
  ["popculture", popculture],
  ["nature", nature],
  ["geography", geography2],
  ["everyday", everyday2],
  ["popculture", popculture2],
  ["nature", nature2],
  ...(extra as CompactPrompt[]).map((c) => [c.category as BankPrompt["category"], [expand(c)]] as [BankPrompt["category"], unknown]),
];

const ALL: BankPrompt[] = [];
{
  const seenText = new Set<string>();
  const seenId = new Set<string>();
  for (const [category, list] of SOURCES) {
    for (const raw of list as RawPrompt[]) {
      const t = normalize(raw.text);
      if (seenText.has(t) || seenId.has(raw.id)) continue;
      const p = build(raw, category);
      if (!p.answers.length) continue;
      seenText.add(t);
      seenId.add(raw.id);
      ALL.push(p);
    }
  }
}

// Themed packs: separate from the daily/unlimited pool, played as fixed dives of 7 in file order.
const PACK_PROMPTS: Record<string, BankPrompt[]> = {
  sports: (sportsPack as RawPrompt[]).map((raw) => build(raw, "pack")).filter((p) => p.answers.length > 0),
};

const BY_ID = new Map([...ALL, ...Object.values(PACK_PROMPTS).flat()].map((p) => [p.id, p]));

// The Endless Dive: every bank prompt (or one category's) in a fixed seeded order,
// cut into numbered games of 7. Played like a pack: each game once.
function endlessPrompts(pack: string): BankPrompt[] | null {
  const m = /^endless-(mixed|geography|everyday|popculture|nature)$/.exec(pack);
  if (!m) return null;
  const pool = ALL.filter((p) => m[1] === "mixed" || p.category === m[1]);
  return shuffled(pool, 0x656e646c);
}

function packPrompts(pack: string): BankPrompt[] {
  return PACK_PROMPTS[pack] ?? endlessPrompts(pack) ?? [];
}

export function packDiveCount(pack: string): number {
  return Math.floor(packPrompts(pack).length / ROUNDS_PER_DAY);
}

export function packDivePrompts(pack: string, dive: number): BankPrompt[] | null {
  if (dive < 1 || dive > packDiveCount(pack)) return null;
  return packPrompts(pack).slice((dive - 1) * ROUNDS_PER_DAY, dive * ROUNDS_PER_DAY);
}

export function promptById(id: string) {
  return BY_ID.get(id);
}

export function allPromptIds() {
  return ALL.map((p) => p.id);
}

// ---------- matching ----------

export type MatchResult =
  | { kind: "exact"; answer: BankAnswer }
  | { kind: "fuzzy"; answer: BankAnswer }
  | { kind: "ambiguous" }
  | { kind: "none" };

export function matchAnswer(prompt: BankPrompt, input: string): MatchResult {
  const n = normalize(input);
  if (!n) return { kind: "none" };
  const hit = prompt.exact.get(n) ?? prompt.loose.get(looseKey(n));
  if (hit) return { kind: "exact", answer: hit };

  const key = looseKey(n);
  const budget = typoBudget(key.length);
  if (budget === 0) return { kind: "none" };
  let best = budget + 1;
  let found: BankAnswer[] = [];
  for (const k of prompt.keys) {
    const d = editDistance(key, k.key, budget);
    if (d < best) {
      best = d;
      found = [k.answer];
    } else if (d === best && !found.includes(k.answer)) {
      found.push(k.answer);
    }
  }
  if (best > budget || found.length === 0) return { kind: "none" };
  if (found.length > 1) return { kind: "ambiguous" };
  return { kind: "fuzzy", answer: found[0] };
}

// ---------- daily schedule ----------

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], seed: number): T[] {
  const rnd = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const scheduleCache = new Map<number, string[]>();

/**
 * Prompt ids for dive #dayNumber. Walks through the bank in a seeded order,
 * reshuffling each time it runs out, so prompts don't repeat until every
 * prompt has been used.
 */
export function dailyPromptIds(dayNumber: number): string[] {
  const cached = scheduleCache.get(dayNumber);
  if (cached) return cached;
  const ids = ALL.map((p) => p.id).sort();
  const n = ids.length;
  const start = (dayNumber - 1) * ROUNDS_PER_DAY;
  const out: string[] = [];
  let pos = start;
  while (out.length < ROUNDS_PER_DAY && out.length < n) {
    const cycle = Math.floor(pos / n);
    const id = shuffled(ids, 0x6b72696c + cycle * 7919)[pos % n];
    if (!out.includes(id)) out.push(id);
    pos++;
  }
  scheduleCache.set(dayNumber, out);
  return out;
}

/**
 * Random prompts for unlimited: never today's daily prompts, unseen ones first.
 * `recycled` is true when there weren't enough unseen prompts left.
 */
export function randomPromptIds(count: number, category: CategoryId, exclude: string[], seen: string[]) {
  const pool = ALL.filter((p) => (category === "mixed" || p.category === category) && !exclude.includes(p.id)).map((p) => p.id);
  const seed = () => Math.floor(Math.random() * 2 ** 31);
  const fresh = shuffled(pool.filter((id) => !seen.includes(id)), seed());
  const old = shuffled(pool.filter((id) => seen.includes(id)), seed());
  const ids = [...fresh, ...old].slice(0, count);
  return { ids, recycled: fresh.length < count };
}
