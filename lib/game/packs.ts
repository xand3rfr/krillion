export type PackInfo = {
  id: string;
  title: string;
  tagline: string;
  blurb: string;
};

export const PACKS: PackInfo[] = [
  {
    id: "sports",
    title: "Sports",
    tagline: "THE SPORTS PACK",
    blurb: "Leagues, legends, and the long tail of the box score.",
  },
];

export function packInfo(id: string) {
  return PACKS.find((p) => p.id === id);
}

/** A pack dive is identified by "<pack>:<n>" wherever a date would go. */
export function packGameKey(pack: string, dive: number) {
  return `${pack}:${dive}`;
}

export function parsePackGameKey(key: unknown): { pack: string; dive: number } | null {
  if (typeof key !== "string") return null;
  const m = /^([a-z][a-z0-9-]{0,39}):([1-9]\d{0,3})$/.exec(key);
  return m ? { pack: m[1], dive: Number(m[2]) } : null;
}
