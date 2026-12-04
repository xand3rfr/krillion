// Original pixel-art sprites, drawn from character grids at runtime.
import type { TierId } from "@/lib/game/tiers";
import { SHEETS, type Palette } from "./sprite-data";

const cache = new Map<string, string>();

const GOLD_RAMP = ["#5c3f05", "#c2901f", "#ffd166", "#ffe08a", "#fff6d6"];

function luminance(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Same sprite in gold: every colour mapped onto a gold ramp by brightness; pupils stay dark. */
function goldify(p: Palette): Palette {
  const out: Palette = {};
  for (const [k, v] of Object.entries(p)) {
    out[k] = k === "E" ? "#050a14" : GOLD_RAMP[Math.min(4, Math.floor(luminance(v) * 5))];
  }
  return out;
}

function render(name: string, gold: boolean): string {
  const sheet = SHEETS[name] ?? SHEETS.krill;
  const palette = gold ? goldify(sheet.palette) : sheet.palette;
  const { grid } = sheet;
  const w = Math.max(...grid.map((r) => r.length));
  const size = Math.max(32, w, grid.length);
  const ox = Math.floor((size - w) / 2);
  const oy = Math.floor((size - grid.length) / 2);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  grid.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const col = palette[ch];
      if (!col) return;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }),
  );
  return c.toDataURL("image/png");
}

/** Data URL for a sprite (tier icon or character). Client only. */
export function sprite(name: "krill" | "krill-gold" | TierId | (string & {}), gold = false): string {
  const key = `${name}${gold ? ":gold" : ""}`;
  let url = cache.get(key);
  if (!url) cache.set(key, (url = render(name, gold)));
  return url;
}
