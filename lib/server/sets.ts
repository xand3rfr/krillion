import type { CategoryId } from "../game/categories";
import { dayNumberFor, etDateString, isValidDateString, nextResetISO } from "../game/day";
import { ROUNDS_PER_DAY } from "../game/tiers";
import type { DiveSet, Mode } from "../game/types";
import { dailyPromptIds, promptById, randomPromptIds, type BankPrompt } from "./bank";
import { sign, verify, type SetToken } from "./sign";

export function dailySet(date: string, mode: "daily" | "archive"): DiveSet {
  const dayNumber = dayNumberFor(date);
  return {
    mode,
    date,
    dayNumber,
    resetsAt: nextResetISO(),
    prompts: dailyPromptIds(dayNumber).map((id, i) => ({
      id: `p${i + 1}`,
      text: promptById(id)!.text,
    })),
  };
}

export async function unlimitedSet(category: CategoryId, seen: string[], secret: string) {
  const today = dailyPromptIds(dayNumberFor(etDateString()));
  const { ids, recycled } = randomPromptIds(ROUNDS_PER_DAY, category, today, seen);
  const token: SetToken = { v: 1, kind: "unlimited", ids, issuedAt: Date.now() };
  const set: DiveSet = {
    mode: "unlimited",
    date: "unlimited",
    dayNumber: 0,
    resetsAt: nextResetISO(),
    prompts: ids.map((id) => ({ id, text: promptById(id)!.text })),
    token: await sign(token, secret),
  };
  return { ...set, recycled };
}

export type Resolved = {
  prompt: BankPrompt;
  scope: Mode;
  /** what the receipt and reveal token are scoped to */
  game: string;
  round: string;
};

export type ResolveError = { status: number; error: string };

/** Map a client's (mode, date, promptId, token) to the bank prompt, or explain why not. */
export async function resolvePrompt(
  body: { mode?: unknown; date?: unknown; promptId?: unknown; token?: unknown },
  secret: string,
): Promise<Resolved | ResolveError> {
  const mode = body.mode ?? "daily";
  const promptId = body.promptId;
  if (typeof promptId !== "string") return { status: 400, error: "bad prompt" };

  if (mode === "unlimited") {
    const set = await verify<SetToken>(body.token, secret);
    if (!set || set.kind !== "unlimited") return { status: 400, error: "bad set" };
    const idx = set.ids.indexOf(promptId);
    const prompt = idx >= 0 ? promptById(promptId) : undefined;
    if (!prompt) return { status: 400, error: "bad prompt" };
    return { prompt, scope: "unlimited", game: String(body.token).split(".")[1], round: `r${idx + 1}` };
  }

  if ((mode !== "daily" && mode !== "archive") || !isValidDateString(body.date)) {
    return { status: 400, error: "bad date" };
  }
  const date = body.date;
  const today = etDateString();
  if (mode === "daily" && date !== today) return { status: 403, error: "midnight passed" };
  if (mode === "archive" && (date >= today || dayNumberFor(date) < 1)) {
    return { status: 400, error: "not in the archive" };
  }
  const m = /^p([1-7])$/.exec(promptId);
  if (!m) return { status: 400, error: "bad prompt" };
  const round = Number(m[1]);
  const prompt = promptById(dailyPromptIds(dayNumberFor(date))[round - 1]);
  if (!prompt) return { status: 404, error: "missing prompt" };
  return { prompt, scope: mode, game: date, round: `r${round}` };
}

export function isError(r: Resolved | ResolveError): r is ResolveError {
  return "error" in r;
}
