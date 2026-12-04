"use client";

import { useSyncExternalStore } from "react";
import { setPref, usePrefs } from "@/lib/client/prefs";
import { sprite } from "@/lib/client/sprites";
import { loadHistory, statsFromHistory } from "@/lib/client/storage";
import { CHARACTERS, isUnlocked } from "@/lib/game/characters";

const noop = () => () => {};
let cachedBest: number | null = null;
const bestStreak = () => (cachedBest ??= statsFromHistory(loadHistory().daily).maxStreak);

export default function Wardrobe({ onClose }: { onClose: () => void }) {
  const prefs = usePrefs();
  const best = useSyncExternalStore(noop, bestStreak, () => 0);
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <div className="panel" role="dialog" aria-label="Wardrobe" onClick={(e) => e.stopPropagation()}>
        <div className="panel-top">
          <p className="site-menu-title small">WARDROBE</p>
          <button type="button" className="panel-close" aria-label="Close wardrobe" onClick={onClose}>
            X
          </button>
        </div>
        <p className="pref-desc">
          Keep a daily streak to unlock new dive buddies. Best streak: <b>{best}</b>
        </p>
        <div className="wardrobe-grid">
          {CHARACTERS.map((c) => {
            const open = isUnlocked(c, best);
            const on = prefs.character === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={!open}
                aria-pressed={on}
                className={on ? "wardrobe-item on" : "wardrobe-item"}
                style={{ ["--wc" as string]: c.color }}
                onClick={() => setPref("character", c.id)}
              >
                {ready && <img src={sprite(c.sprite)} alt="" width={48} height={48} className={open ? undefined : "locked"} />}
                <span className="wardrobe-name">{open ? c.name : "???"}</span>
                <span className="wardrobe-sub">{on ? "diving with you" : open ? c.blub : `streak ${c.unlockStreak}`}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
