// Player preferences (settings menu + wardrobe), kept in localStorage.
import { useSyncExternalStore } from "react";

export type Prefs = {
  character: string;
  lowPower: boolean;
  colorblind: boolean;
  answerCorrections: boolean;
  clearRejected: boolean;
  shareLink: boolean;
};

const KEY = "krillion:prefs:v1";
const DEFAULTS: Prefs = {
  character: "krill",
  lowPower: false,
  colorblind: false,
  answerCorrections: true,
  clearRejected: false,
  shareLink: false,
};

let current: Prefs | null = null;
const listeners = new Set<() => void>();

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

function apply(p: Prefs) {
  const root = document.documentElement;
  root.classList.toggle("colorblind", p.colorblind);
  root.toggleAttribute("data-low-power", p.lowPower);
}

export function getPrefs(): Prefs {
  if (typeof window === "undefined") return DEFAULTS;
  if (!current) {
    current = load();
    apply(current);
  }
  return current;
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  current = { ...getPrefs(), [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
  apply(current);
  listeners.forEach((l) => l());
}

export function subscribePrefs(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribePrefs, getPrefs, () => DEFAULTS);
}

/** Lets any button open the settings or wardrobe dialog hosted by the site menu. */
export const OPEN_SETTINGS = "krillion:open-settings";
export const OPEN_WARDROBE = "krillion:open-wardrobe";
