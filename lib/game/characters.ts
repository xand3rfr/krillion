export type Poke = "roll" | "dart" | "jet" | "chomp" | "punch";

export type Character = {
  id: string;
  name: string;
  /** sprite key in lib/client/sprite-data.ts */
  sprite: string;
  color: string;
  blub: string;
  poke: Poke;
  pokeMs: number;
  /** daily streak needed to unlock */
  unlockStreak: number;
};

export const CHARACTERS: Character[] = [
  { id: "krill", name: "The Krill", sprite: "krill", color: "#ff5d8f", blub: "blub!", poke: "roll", pokeMs: 950, unlockStreak: 0 },
  { id: "schooler", name: "Schooler", sprite: "schooler", color: "#4de3ff", blub: "glub!", poke: "dart", pokeMs: 900, unlockStreak: 5 },
  { id: "rare", name: "Rare Squid", sprite: "rare", color: "#ff5252", blub: "blorp!", poke: "jet", pokeMs: 1050, unlockStreak: 14 },
  { id: "deepcut", name: "Deep Cut Angler", sprite: "deepcut", color: "#9d7bff", blub: "chomp!", poke: "chomp", pokeMs: 950, unlockStreak: 30 },
  { id: "evil-krill", name: "Evil Krill", sprite: "evil-krill", color: "#ff303b", blub: "mwahaha!", poke: "roll", pokeMs: 950, unlockStreak: 45 },
  { id: "hackmanite", name: "Hackmanite", sprite: "hackmanite", color: "#dfefee", blub: "glimmer!", poke: "roll", pokeMs: 950, unlockStreak: 60 },
  { id: "fossil-krill", name: "Fossil Krill", sprite: "fossil-krill", color: "#e8cfa4", blub: "rattle!", poke: "roll", pokeMs: 950, unlockStreak: 75 },
  { id: "mantis-shrimp", name: "Mantis Shrimp", sprite: "mantis-shrimp", color: "#ed9359", blub: "pow!", poke: "punch", pokeMs: 750, unlockStreak: 100 },
  { id: "leviathan", name: "Leviathan", sprite: "leviathan", color: "#b4f542", blub: "grrrblub!", poke: "roll", pokeMs: 950, unlockStreak: 150 },
];

export function character(id: string): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function isUnlocked(c: Character, bestStreak: number) {
  return c.unlockStreak === 0 || bestStreak >= c.unlockStreak;
}
