import type { TierId } from "./tiers";

export type Mode = "daily" | "archive" | "unlimited" | "pack" | "room";

export type PublicPrompt = { id: string; text: string };

/** What /api/today, /api/archive/[n] and /api/unlimited return. */
export type DiveSet = {
  mode: Mode;
  /** daily/archive: ET date; unlimited: "unlimited"; pack: "<pack>:<dive>" */
  date: string;
  /** daily/archive: dive number; unlimited: run number */
  dayNumber: number;
  resetsAt: string;
  prompts: PublicPrompt[];
  /** unlimited only: signed list of prompt ids so the server can trust them */
  token?: string;
  /** unlimited only: there weren't enough unseen prompts, so some repeat */
  recycled?: boolean;
  /** pack only */
  pack?: { id: string; title: string; tagline: string; dives: number };
};

export type RoundResult = {
  promptId: string;
  promptText: string;
  rawAnswer: string | null;
  answer: string | null;
  tier: TierId | null;
  score: number;
  quip?: string;
  receipt?: string;
};

export type SubmitResponse =
  | { accepted: true; answer: string; tier: TierId; score: number; receipt: string; quip?: string }
  | { accepted: false; correction: string }
  | { accepted: false; checkSpelling: true }
  | { accepted: false; receipt?: string; rejectionReason?: string };

export type AnswerSheetEntry = { answer: string; tier: TierId };
