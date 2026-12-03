import { MISS_EMOJI, TIERS, type TierId } from "./tiers";

export type ShareTier = TierId | "miss";

function strip(tiers: ShareTier[]) {
  return tiers.map((t) => (t === "miss" ? MISS_EMOJI : TIERS[t].emoji)).join("");
}

export function buildShareText(dayNumber: number, score: number, tiers: ShareTier[]) {
  return `Krillion #${dayNumber} 🦐\n${score}\n\n${strip(tiers)}`;
}

export function buildArchiveShareText(dayNumber: number, score: number, tiers: ShareTier[]) {
  return `Krillion ⟲ #${dayNumber} 🦐\n${score}\n\n${strip(tiers)}`;
}

export function buildUnlimitedShareText(game: number, score: number, tiers: ShareTier[]) {
  return `Krillion ∞ #${game} 🦐\n${score}\n\n${strip(tiers)}`;
}

export function buildPackShareText(title: string, dive: number, score: number, tiers: ShareTier[]) {
  return `Krillion ${title} #${dive} 🦐\n${score}\n\n${strip(tiers)}`;
}

export function withShareLink(text: string, origin: string, path = "") {
  return `${text}\n\n${origin}${path}`;
}
