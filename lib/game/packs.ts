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

const CATEGORY_LABEL: Record<string, string> = {
  mixed: "",
  geography: " · GEOGRAPHY",
  everyday: " · EVERYDAY",
  popculture: " · POP CULTURE",
  nature: " · NATURE",
};

export function packInfo(id: string): PackInfo | undefined {
  const m = /^endless-(\w+)$/.exec(id);
  if (m && m[1] in CATEGORY_LABEL) {
    return { id, title: "Endless", tagline: `THE ENDLESS DIVE${CATEGORY_LABEL[m[1]]}`, blurb: "dive after dive" };
  }
  return PACKS.find((p) => p.id === id);
}

export const isEndless = (id: string | undefined) => !!id && id.startsWith("endless-");

/** A pack dive is identified by "<pack>:<n>" wherever a date would go. */
export function packGameKey(pack: string, dive: number) {
  return `${pack}:${dive}`;
}

export function parsePackGameKey(key: unknown): { pack: string; dive: number } | null {
  if (typeof key !== "string") return null;
  const m = /^([a-z][a-z0-9-]{0,39}):([1-9]\d{0,3})$/.exec(key);
  return m ? { pack: m[1], dive: Number(m[2]) } : null;
}
