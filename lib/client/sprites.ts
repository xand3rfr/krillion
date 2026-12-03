// Original pixel-art sprites, drawn from character grids at runtime.
import type { TierId } from "@/lib/game/tiers";

type Palette = Record<string, string>;

const KRILL = [
  "................",
  "..........o..o..",
  ".........o..o...",
  "....ooooo..o....",
  "..ooPPPPPoo.....",
  ".oPPLLLLPPPo....",
  ".oPLPPPPPPEPo...",
  "oPPPPPPPPPPPo...",
  "oPDPDPDPPPPo....",
  "oPPDPDPDPPo.....",
  ".oPP.D.D.D......",
  ".oPPo...........",
  "..oPPo..........",
  "...oPPoo........",
  "....oooo........",
  "................",
];

const FISH = [
  "................",
  "................",
  "................",
  "......oooo......",
  "....ooCCCCoo....",
  "o..oCCLLLLCCo...",
  "oo.oCLLLLLLEWo..",
  "oCooCCLLLLLCCCo.",
  "oo.oCCCLLLCCCo..",
  "o...ooCCCCCoo...",
  "......oooo......",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const CLOWN = [
  "................",
  "................",
  "................",
  "......oooo......",
  "....ooOWOOoo....",
  "o..oOOWOOWOOo...",
  "oo.oOOWOOWOEWo..",
  "oOooOOWOOWOOOOo.",
  "oo.oOOWOOWOOOo..",
  "o...ooOWOOWoo...",
  "......oooo......",
  "................",
  "................",
  "................",
  "................",
  "................",
];

const PLANKTON = [
  "................",
  "................",
  "..o..........o..",
  "...o........o...",
  "....o.oooo.o....",
  ".....oPPPPo.....",
  "....oPLLPPPo....",
  "....oPLEPPPo....",
  "....oPPPPPPo....",
  ".....oPPPPo.....",
  "......oPPo......",
  ".......oo.......",
  "......o..o......",
  ".....o....o.....",
  "................",
  "................",
];

const SQUID = [
  ".......oo.......",
  "......oRRo......",
  ".....oRRRRo.....",
  "....oRRLRRRo....",
  "...oRRLRRRRRo...",
  "...oRRRRRRRRo...",
  "...oRERRRRERo...",
  "...oRRRRRRRRo...",
  "....oRRRRRRo....",
  "....oRoRRoRo....",
  "...oRo.oo.oRo...",
  "...oR..oo..Ro...",
  "..oR..oRRo..Ro..",
  "..o...oR.Ro..o..",
  ".....oR...Ro....",
  "................",
];

const ANGLER = [
  ".......YY.......",
  "......YYYY......",
  "......oYYo......",
  ".........o......",
  "....oooooo......",
  "..ooVVVVVVoo...o",
  ".oVVVVVVVEVVo.oo",
  "oVVVVVVVVVVVooVo",
  "oVTVTVTVVVVVVVVo",
  "oVVTVTVTVVVVooVo",
  ".oVVVVVVVVVVo.oo",
  "..ooVVVVVVoo...o",
  "....oooooo......",
  "................",
  "................",
  "................",
];

const PINK: Palette = { o: "#7d1d3c", P: "#ff5d8f", L: "#ffa3bf", D: "#cf3a6b", E: "#050a14" };
const GOLD: Palette = { o: "#7a5a10", P: "#ffd166", L: "#fff1c4", D: "#c29a2e", E: "#050a14" };

const SHEETS: Record<string, [string[], Palette]> = {
  krill: [KRILL, PINK],
  "krill-gold": [KRILL, GOLD],
  plankton: [PLANKTON, { o: "#3d4f6e", P: "#8fa3c4", L: "#d7e1f2", E: "#050a14" }],
  tooclever: [CLOWN, { o: "#7d4a1d", O: "#ff9f43", W: "#fff1e0", E: "#050a14" }],
  schooler: [FISH, { o: "#127a99", C: "#4de3ff", L: "#b8f6ff", E: "#050a14", W: "#ffffff" }],
  rare: [SQUID, { o: "#7a1f1f", R: "#ff5252", L: "#ffb3b3", E: "#050a14" }],
  deepcut: [ANGLER, { o: "#3a2370", V: "#9d7bff", T: "#e8f1ff", E: "#050a14", Y: "#ffd166" }],
  krillion: [KRILL, GOLD],
};

const cache = new Map<string, string>();

function render(name: string): string {
  const [grid, pal] = SHEETS[name];
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  grid.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const col = pal[ch];
      if (!col) return;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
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
