"use client";

import { useSyncExternalStore } from "react";
import { loadCategory, loadHistory } from "@/lib/client/storage";
import { packGameKey } from "@/lib/game/packs";
import DiveGame from "../../components/DiveGame";

const noop = () => () => {};

/** The next Endless game you haven't played in the chosen category. */
function nextGame(): string {
  const cat = loadCategory();
  const played = loadHistory().pack;
  let n = 1;
  while (played[packGameKey(`endless-${cat}`, n)]) n++;
  return `${cat}:${n}`;
}

export default function Unlimited() {
  const key = useSyncExternalStore(noop, nextGame, () => null);
  if (!key) return null;
  const [cat, n] = key.split(":");
  return <DiveGame key={key} mode="pack" packId={`endless-${cat}`} packDive={Number(n)} />;
}
