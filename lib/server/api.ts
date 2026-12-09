// Request handlers for /api/*. Cloudflare Pages Functions in /functions call these.
import { isCategoryId } from "../game/categories";
import { dateForDayNumber, dayNumberFor, etDateString, isValidDateString } from "../game/day";
import { MAX_ANSWER_LENGTH, ROUNDS_PER_DAY, TIERS } from "../game/tiers";
import type { AnswerSheetEntry, SubmitResponse } from "../game/types";
import { matchAnswer } from "./bank";
import { PACKS, parsePackGameKey } from "../game/packs";
import { packDiveCount } from "./bank";
import { dailySet, isError, packSet, resolvePrompt, unlimitedSet } from "./sets";
import { sign, verify, type Receipt, type RevealToken } from "./sign";

import type { D1 } from "./rooms";
import { verifyAnswer, type AI } from "./verify";

export type Env = { KRILLION_SECRET?: string; DB?: D1; AI?: AI };

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const ID = /^[A-Za-z0-9_-]{8,128}$/;

async function body(req: Request): Promise<Record<string, unknown> | null> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
}

/** Wraps a handler so a missing secret is a clear 500 instead of a crash. */
export function handler(fn: (req: Request, secret: string, params: Record<string, string>, env: Env) => Promise<Response>) {
  return async (ctx: { request: Request; env: Env; params?: Record<string, string | string[]> }) => {
    const secret = ctx.env.KRILLION_SECRET;
    if (!secret) return json({ error: "Server is missing KRILLION_SECRET." }, 500);
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(ctx.params ?? {})) params[k] = Array.isArray(v) ? v.join("/") : v;
    return fn(ctx.request, secret, params, ctx.env);
  };
}

export async function today() {
  return json(dailySet(etDateString(), "daily"));
}

export async function archive(day: string) {
  const n = Number(day);
  const latest = dayNumberFor(etDateString());
  if (!Number.isSafeInteger(n) || n < 1 || n >= latest) {
    return json({ error: "That dive isn't in the archive." }, 404);
  }
  return json(dailySet(dateForDayNumber(n), "archive"));
}

export async function packs() {
  return json(PACKS.map((p) => ({ ...p, dives: packDiveCount(p.id) })));
}

export async function packDive(pack: string, dive: string) {
  const set = packSet(pack, Number(dive));
  return set ? json(set) : json({ error: "That pack dive doesn't exist." }, 404);
}

export async function unlimited(req: Request, secret: string) {
  const b = (await body(req)) ?? {};
  const category = isCategoryId(b.category) ? b.category : "mixed";
  const seen = Array.isArray(b.seen) ? b.seen.filter((s): s is string => typeof s === "string").slice(0, 2000) : [];
  return json(await unlimitedSet(category, seen, secret));
}

export async function submit(req: Request, secret: string, env: Env = {}) {
  const b = await body(req);
  if (!b) return json({ error: "bad request" }, 400);
  const { answer, playerId, runId, previewCorrection } = b;
  if (
    typeof answer !== "string" ||
    answer.length > MAX_ANSWER_LENGTH ||
    typeof playerId !== "string" ||
    !ID.test(playerId) ||
    typeof runId !== "string" ||
    !ID.test(runId)
  ) {
    return json({ error: "bad request" }, 400);
  }
  const resolved = await resolvePrompt(b, secret);
  if (isError(resolved)) return json({ error: resolved.error }, resolved.status);
  const { prompt, scope, game, round } = resolved;

  const receipt = (a: string | null, score: number) =>
    sign({ v: 1, scope, game, round, playerId, runId, answer: a, score, issuedAt: Date.now() } satisfies Receipt, secret);

  const result = matchAnswer(prompt, answer);
  const verified = result.kind === "none" ? await verifyAnswer(prompt, answer, env.AI, env.DB) : null;
  let res: SubmitResponse;
  if (result.kind === "fuzzy" && previewCorrection === true) {
    res = { accepted: false, correction: result.answer.answer };
  } else if (result.kind === "exact" || result.kind === "fuzzy") {
    const { answer: canonical, tier } = result.answer;
    const score = TIERS[tier].score;
    res = { accepted: true, answer: canonical, tier, score, receipt: await receipt(canonical, score) };
  } else if (result.kind === "ambiguous" && previewCorrection === true) {
    res = { accepted: false, checkSpelling: true };
  } else if (verified) {
    // Not on the list, but checked against Wikipedia and judged a real answer.
    const v = verified;
    const score = TIERS[v.tier].score;
    res = { accepted: true, answer: v.answer, tier: v.tier, score, receipt: await receipt(v.answer, score), quip: "off the charts — verified at sea." };
  } else {
    res = { accepted: false, receipt: await receipt(null, 0) };
  }
  return json(res);
}

/** Checks the round receipts add up to the score and returns a token that unlocks the answer sheets. */
export async function complete(req: Request, secret: string) {
  const b = await body(req);
  if (!b) return json({ error: "bad request" }, 400);
  const { mode, date, playerId, runId, score, receipts, setToken } = b;
  if (
    typeof playerId !== "string" ||
    typeof runId !== "string" ||
    typeof score !== "number" ||
    !Array.isArray(receipts) ||
    receipts.length > ROUNDS_PER_DAY * 4
  ) {
    return json({ error: "bad request" }, 400);
  }
  let game: string;
  if (mode === "unlimited" && typeof setToken === "string") game = setToken.split(".")[1];
  else if ((mode === "daily" || mode === "archive") && isValidDateString(date)) game = date;
  else if (mode === "pack" && parsePackGameKey(date)) game = date as string;
  else if (mode === "room" && typeof date === "string" && /^room:[A-Z]{4}$/.test(date)) game = date;
  else return json({ error: "bad request" }, 400);

  const best = new Map<string, number>();
  for (const r of receipts) {
    const rc = await verify<Receipt>(r, secret);
    if (!rc || rc.playerId !== playerId || rc.runId !== runId || rc.game !== game) continue;
    best.set(rc.round, Math.max(best.get(rc.round) ?? 0, rc.score));
  }
  const verified = [...best.values()].reduce((a, c) => a + c, 0);
  if (verified !== score) return json({ error: "score does not match receipts" }, 400);

  const reveal = await sign({ v: 1, kind: "reveal", scope: mode as RevealToken["scope"], game, playerId } satisfies RevealToken, secret);
  return json({ reveal });
}

/** Full answer sheet for one round, once the dive is finished. */
export async function answers(req: Request, secret: string) {
  const b = await body(req);
  if (!b) return json({ error: "bad request" }, 400);
  let r = await resolvePrompt(b, secret);
  // A daily answer sheet can be opened after midnight, when that date is already archived.
  if (b.mode === "daily" && isError(r) && r.status === 403) r = await resolvePrompt({ ...b, mode: "archive" }, secret);
  if (isError(r)) return json({ error: r.error }, r.status);

  const token = await verify<RevealToken>(b.reveal, secret);
  if (!token || token.kind !== "reveal" || token.game !== r.game) {
    return json({ error: "finish the dive first" }, 403);
  }
  const list: AnswerSheetEntry[] = [...r.prompt.answers].sort(
    (a, c) => TIERS[c.tier].score - TIERS[a.tier].score || a.answer.localeCompare(c.answer),
  );
  return json({ promptId: b.promptId, text: r.prompt.text, answers: list });
}
