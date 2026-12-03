import "server-only";
import geography from "@/data/prompts/geography.json";
import everyday from "@/data/prompts/everyday.json";
import popculture from "@/data/prompts/popculture.json";
import nature from "@/data/prompts/nature.json";
import { ROUNDS_PER_DAY, isTierId, type TierId } from "@/lib/game/tiers";
import { editDistance, looseKey, normalize, typoBudget } from "./match";

type RawAnswer = { a: string; t: string; alias?: string[] };
type RawPrompt = { id: string; text: string; answers: RawAnswer[] };

export type BankAnswer = { answer: string; tier: TierId };
export type BankPrompt = {
  id: string;
  text: string;
  answers: BankAnswer[];
  exact: Map<string, BankAnswer>;
  loose: Map<string, BankAnswer>;
  /** loose key per answer/alias, for fuzzy search */
  keys: { key: string; answer: BankAnswer }[];
};

function build(raw: RawPrompt): BankPrompt {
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
  return { id: raw.id, text: raw.text, answers, exact, loose, keys };
}

const ALL: BankPrompt[] = (
  [geography, everyday, popculture, nature] as unknown as RawPrompt[][]
)
  .flat()
  .map(build)
  .filter((p) => p.answers.length > 0);

const BY_ID = new Map(ALL.map((p) => [p.id, p]));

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

export function randomPromptIds(count: number, exclude: string[]): string[] {
  const pool = ALL.map((p) => p.id).filter((id) => !exclude.includes(id));
  return shuffled(pool, Math.floor(Math.random() * 2 ** 31)).slice(0, count);
}
