export type TierId =
  | "plankton"
  | "tooclever"
  | "schooler"
  | "rare"
  | "deepcut"
  | "krillion";

export type Tier = {
  id: TierId;
  name: string;
  score: number;
  emoji: string;
  blurb: string;
  /** fraction of the dive-log chart height */
  depth: number;
  color: string;
  hex: string;
};

export const TIERS: Record<TierId, Tier> = {
  plankton: {
    id: "plankton",
    name: "Plankton",
    score: 10,
    emoji: "🫧",
    blurb: "The answer everyone blurts out.",
    depth: 0.08,
    color: "var(--tier-plankton)",
    hex: "#8fa3c4",
  },
  tooclever: {
    id: "tooclever",
    name: "Too Clever",
    score: 15,
    emoji: "🤡",
    blurb: "A famously “obscure” pick. Everyone reaches for it.",
    depth: 0.18,
    color: "var(--tier-tooclever)",
    hex: "#ff9f43",
  },
  schooler: {
    id: "schooler",
    name: "Schooler",
    score: 30,
    emoji: "🐟",
    blurb: "Solid — swims with the school.",
    depth: 0.36,
    color: "var(--tier-schooler)",
    hex: "#4de3ff",
  },
  rare: {
    id: "rare",
    name: "Rare",
    score: 60,
    emoji: "🦑",
    blurb: "Genuinely uncommon. Nice pull.",
    depth: 0.6,
    color: "var(--tier-rare)",
    hex: "#ff5252",
  },
  deepcut: {
    id: "deepcut",
    name: "Deep Cut",
    score: 85,
    emoji: "🏮",
    blurb: "True obscurity. Few go this deep.",
    depth: 0.82,
    color: "var(--tier-deepcut)",
    hex: "#9d7bff",
  },
  krillion: {
    id: "krillion",
    name: "One in a Krillion",
    score: 100,
    emoji: "🌟",
    blurb: "The designated gem. Trench floor.",
    depth: 0.97,
    color: "var(--tier-krillion)",
    hex: "#ffd166",
  },
};

export const TIER_IDS = Object.keys(TIERS) as TierId[];

export function isTierId(v: unknown): v is TierId {
  return typeof v === "string" && Object.hasOwn(TIERS, v);
}

export const ROUNDS_PER_DAY = 7;
export const MAX_DAY_SCORE = 700;
export const MISS_EMOJI = "⬛";
export const ANSWER_MS = 25_000;
export const PREVIEW_MS = 3_000;
export const MAX_ANSWER_LENGTH = 256;

export const SCORE_BANDS: {
  min: number;
  tier: TierId;
  range: string;
  verdict: string;
}[] = [
  { min: 0, tier: "plankton", range: "0–150", verdict: "Plankton. Plenty of ocean left down there." },
  { min: 151, tier: "schooler", range: "151–250", verdict: "Schooler. Swimming with the school." },
  { min: 251, tier: "rare", range: "251–350", verdict: "Rare. Below the thermocline. Nice." },
  { min: 351, tier: "deepcut", range: "351–449", verdict: "Deep cut. Seriously deep dive." },
  { min: 450, tier: "krillion", range: "450+", verdict: "One in a krillion. Trench dweller. Absurd." },
];

export function bandFor(score: number) {
  return [...SCORE_BANDS].reverse().find((b) => score >= b.min) ?? SCORE_BANDS[0];
}
