"use client";

import { useSyncExternalStore } from "react";
import { sprite } from "@/lib/client/sprites";
import { TIERS, type TierId } from "@/lib/game/tiers";

const noop = () => () => {};

export default function TierIcon({ tier, size = 19, glow = false }: { tier: TierId | "miss"; size?: number; glow?: boolean }) {
  // Sprites are drawn on a canvas, so only render them in the browser.
  const src = useSyncExternalStore(
    noop,
    () => (tier === "miss" ? "" : sprite(tier)),
    () => "",
  );
  if (tier === "miss") {
    return (
      <span
        aria-label="miss"
        className="tier-icon miss"
        style={{ width: size * 0.6, height: size * 0.6, margin: size * 0.2 }}
      />
    );
  }
  return (
    <img
      className="tier-icon"
      src={src || undefined}
      alt={TIERS[tier].name}
      width={size}
      height={size}
      style={glow ? { filter: `drop-shadow(0 0 6px ${TIERS[tier].hex})` } : undefined}
    />
  );
}
