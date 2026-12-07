// Everything the player keeps lives in localStorage.
import { addDays, etDateString } from "@/lib/game/day";
import type { DiveSet, Mode, RoundResult } from "@/lib/game/types";

const PLAYER_KEY = "krillion:player:v1";
const GAME_KEY = "krillion:game:v1";
const HISTORY_KEY = "krillion:stats:v1";
const UNLIMITED_KEY = "krillion:unlimited:v1";

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function newId() {
  return crypto.randomUUID();
}

export function getPlayerId(): string {
  let id: string | null = null;
  try {
    id = localStorage.getItem(PLAYER_KEY);
    if (!id) localStorage.setItem(PLAYER_KEY, (id = newId()));
  } catch {
    id = newId();
  }
  return id;
}

// ---------- in-progress dive ----------

export type Phase = "intro" | "preview" | "answering" | "feedback" | "done";

export type GameState = {
  mode: Mode;
  runId: string;
  date: string;
  dayNumber: number;
  roundIndex: number;
  phase: Phase;
  previewEndsAt: number | null;
  answerEndsAt: number | null;
  results: RoundResult[];
  /** unlimited only */
  set?: DiveSet;
  draft?: string;
};

const gameKey = (mode: Mode) => `${GAME_KEY}:${mode}`;

export function loadGame(mode: Mode, date: string): GameState | null {
  const g = read<GameState>(gameKey(mode));
  return g && g.mode === mode && (mode === "unlimited" || g.date === date) ? g : null;
}
export function saveGame(g: GameState) {
  write(gameKey(g.mode), g);
}
export function clearGame(mode: Mode) {
  try {
    localStorage.removeItem(gameKey(mode));
  } catch {}
}

// ---------- finished dives ----------

export type HistoryEntry = {
  dayNumber: number;
  score: number;
  tiers: (RoundResult["tier"] | "miss")[];
  results: RoundResult[];
  runId: string;
  /** the server's answer-sheet token */
  reveal?: string;
};

export type HistoryMode = "daily" | "archive" | "pack" | "room";
type History = Record<HistoryMode, Record<string, HistoryEntry>>;

export function loadHistory(): History {
  const h = read<History>(HISTORY_KEY);
  return { daily: h?.daily ?? {}, archive: h?.archive ?? {}, pack: h?.pack ?? {}, room: h?.room ?? {} };
}

export function recordFinished(mode: HistoryMode, date: string, entry: HistoryEntry) {
  const h = loadHistory();
  h[mode][date] = entry;
  write(HISTORY_KEY, h);
}

export function setReveal(mode: HistoryMode, date: string, reveal: string) {
  const h = loadHistory();
  if (h[mode][date]) {
    h[mode][date].reveal = reveal;
    write(HISTORY_KEY, h);
  }
}

const SEEN_KEY = "krillion:unlimited-seen:v1";
const CATEGORY_KEY = "krillion:unlimited-category:v1";

/** Prompt ids already served in unlimited, so new dives avoid repeats. */
export function loadSeen(): string[] {
  return read<string[]>(SEEN_KEY) ?? [];
}
export function markSeen(ids: string[], reset: boolean) {
  const seen = reset ? [] : loadSeen();
  write(SEEN_KEY, [...new Set([...seen, ...ids])]);
}

export function loadCategory(): string {
  return read<string>(CATEGORY_KEY) ?? "mixed";
}
export function saveCategory(id: string) {
  write(CATEGORY_KEY, id);
}

export function nextUnlimitedNumber(): number {
  const n = (read<number>(UNLIMITED_KEY) ?? 0) + 1;
  write(UNLIMITED_KEY, n);
  return n;
}

export type Stats = {
  gamesPlayed: number;
  totalScore: number;
  bestScore: number;
  currentStreak: number;
  maxStreak: number;
};

export function statsFromHistory(daily: Record<string, HistoryEntry>, today = etDateString()): Stats {
  const dates = Object.keys(daily)
    .filter((d) => d <= today)
    .sort();
  let total = 0;
  let best = 0;
  for (const d of dates) {
    total += daily[d].score;
    best = Math.max(best, daily[d].score);
  }
  let run = 0;
  let maxRun = 0;
  let prev: string | null = null;
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    maxRun = Math.max(maxRun, run);
    prev = d;
  }
  const current = prev === today || prev === addDays(today, -1) ? run : 0;
  return { gamesPlayed: dates.length, totalScore: total, bestScore: best, currentStreak: current, maxStreak: maxRun };
}
