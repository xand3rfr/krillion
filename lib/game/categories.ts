export const CATEGORIES = [
  { id: "mixed", label: "MIXED" },
  { id: "geography", label: "GEOGRAPHY" },
  { id: "everyday", label: "EVERYDAY" },
  { id: "popculture", label: "POP CULTURE" },
  { id: "nature", label: "NATURE" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function isCategoryId(v: unknown): v is CategoryId {
  return CATEGORIES.some((c) => c.id === v);
}
