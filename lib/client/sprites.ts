// Original pixel-art sprites, drawn from character grids at runtime.
import type { TierId } from "@/lib/game/tiers";
import { SHEETS } from "./sprite-data";

const cache = new Map<string, string>();

function render(name: string): string {
  const { grid, palette } = SHEETS[name];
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

/** Data URL for a sprite. Client only. */
export function sprite(name: "krill" | "krill-gold" | TierId): string {
  let url = cache.get(name);
  if (!url) cache.set(name, (url = render(name)));
  return url;
}
