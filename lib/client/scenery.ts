// Procedural backdrops: sky above the surface, three tiling depth bands, and the seabed.

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext("2d")!] as const;
}

const PX = 4; // chunky pixel size for scenery

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, r: () => number) {
  const puffs = 3 + Math.floor(r() * 3);
  const shade = "rgba(176,206,228,1)";
  const body = "#f4fbff";
  for (const [col, dy] of [
    [shade, PX],
    [body, 0],
  ] as const) {
    ctx.fillStyle = col;
    for (let i = 0; i < puffs; i++) {
      const px = x + (i - puffs / 2) * s * 0.9;
      const rad = s * (0.6 + r() * 0.5) * (i === 0 || i === puffs - 1 ? 0.7 : 1);
      for (let yy = -rad; yy <= 0; yy += PX) {
        const half = Math.sqrt(Math.max(0, rad * rad - yy * yy));
        ctx.fillRect(Math.round((px - half) / PX) * PX, Math.round((y + yy + dy) / PX) * PX, Math.round((half * 2) / PX) * PX, PX);
      }
    }
    ctx.fillRect(Math.round((x - puffs * s * 0.5) / PX) * PX, Math.round((y + dy) / PX) * PX, Math.round((puffs * s) / PX) * PX, PX * 2);
  }
}

/** Sky scene whose bottom edge sits on the water line. */
export function makeSky(w: number) {
  const h = Math.round(w * 1.6);
  const [c, ctx] = canvas(w, h);
  const r = rng(11);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#81cbe8");
  g.addColorStop(0.55, "#a6dcf2");
  g.addColorStop(1, "#d8f0ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // sun
  const sx = w * 0.84;
  const sy = h * 0.68;
  const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 80);
  glow.addColorStop(0, "rgba(255,236,170,.9)");
  glow.addColorStop(1, "rgba(255,236,170,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 80, sy - 80, 160, 160);
  ctx.fillStyle = "#ffe08a";
  for (let yy = -22; yy <= 22; yy += PX) {
    const half = Math.sqrt(22 * 22 - yy * yy);
    ctx.fillRect(Math.round((sx - half) / PX) * PX, Math.round((sy + yy) / PX) * PX, Math.round((half * 2) / PX) * PX, PX);
  }

  for (let i = 0; i < 9; i++) {
    cloud(ctx, r() * w, h * (0.25 + r() * 0.7), 14 + r() * 16, r);
  }

  // little boat on the water line
  const bx = Math.round(w * 0.3);
  const by = h - 6;
  ctx.fillStyle = "#1b2a44";
  ctx.fillRect(bx - 18, by - 8, 36, 6);
  ctx.fillRect(bx - 14, by - 2, 28, 4);
  ctx.fillRect(bx - 6, by - 16, 12, 8);
  ctx.fillStyle = "#e8f1ff";
  ctx.fillRect(bx - 4, by - 14, 3, 3);
  ctx.fillRect(bx + 1, by - 14, 3, 3);
  ctx.fillStyle = "#1b2a44";
  ctx.fillRect(bx - 1, by - 34, 2, 18);
  ctx.fillStyle = "#ff5d8f";
  ctx.fillRect(bx - 10, by - 34, 9, 6);
  return c;
}

function kelp(ctx: CanvasRenderingContext2D, x: number, h: number, r: () => number, col: string) {
  ctx.fillStyle = col;
  const sway = 6 + r() * 10;
  const phase = r() * 6;
  const period = h / (1 + Math.floor(r() * 2));
  for (let y = 0; y < h; y += PX) {
    const cx = x + Math.sin((y / period) * Math.PI * 2 + phase) * sway;
    ctx.fillRect(Math.round(cx / PX) * PX, y, PX * 2, PX);
    if ((y / PX) % 9 === 0) {
      const dir = (y / PX) % 18 === 0 ? 1 : -1;
      for (let k = 0; k < 4; k++) ctx.fillRect(Math.round((cx + dir * (PX * 2 + k * PX)) / PX) * PX, y + k * PX - PX * 2, PX, PX * 2);
    }
  }
}

function rockWall(ctx: CanvasRenderingContext2D, w: number, h: number, side: 1 | -1, r: () => number, col: string, reach: number) {
  ctx.fillStyle = col;
  const p1 = r() * 6;
  const p2 = r() * 6;
  for (let y = 0; y < h; y += PX) {
    const t = (y / h) * Math.PI * 2;
    const depth = reach * (0.55 + 0.25 * Math.sin(t * 2 + p1) + 0.2 * Math.sin(t * 5 + p2));
    const width = Math.round(depth / PX) * PX;
    ctx.fillRect(side === 1 ? 0 : w - width, y, width, PX);
  }
}

/** Seamlessly tiling backdrop for a depth band. */
export function makeBand(kind: "top" | "mid" | "trench", w: number) {
  const h = 900;
  const [c, ctx] = canvas(w, h);
  const r = rng(kind === "top" ? 3 : kind === "mid" ? 5 : 7);
  const col = "rgba(6,14,28,0.95)";
  if (kind === "top") {
    const stalks = Math.max(4, Math.round(w / 70));
    for (let i = 0; i < stalks; i++) {
      const side = i % 2 === 0;
      const x = side ? r() * w * 0.2 : w - r() * w * 0.2 - 8;
      kelp(ctx, x, h, r, col);
    }
  } else if (kind === "mid") {
    rockWall(ctx, w, h, 1, r, col, w * 0.14);
    rockWall(ctx, w, h, -1, r, col, w * 0.14);
    for (let i = 0; i < 3; i++) kelp(ctx, r() * w * 0.12, h, r, "rgba(8,18,34,0.9)");
    for (let i = 0; i < 3; i++) kelp(ctx, w - r() * w * 0.12, h, r, "rgba(8,18,34,0.9)");
  } else {
    rockWall(ctx, w, h, 1, r, col, w * 0.22);
    rockWall(ctx, w, h, -1, r, col, w * 0.22);
  }
  return c;
}

/** Seabed shown at the bottom of the world (7,000 m and below). */
export function makeFloor(w: number) {
  const h = 780;
  const [c, ctx] = canvas(w, h);
  const r = rng(9);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#0b1a30");
  g.addColorStop(1, "#04080f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // dunes
  ctx.fillStyle = "#14243b";
  for (let x = 0; x < w; x += PX) {
    const y = 260 + Math.sin(x / 90) * 18 + Math.sin(x / 31 + 2) * 6;
    ctx.fillRect(x, Math.round(y / PX) * PX, PX, h);
  }
  ctx.fillStyle = "#1b3050";
  for (let x = 0; x < w; x += PX) {
    const y = 260 + Math.sin(x / 90) * 18 + Math.sin(x / 31 + 2) * 6;
    ctx.fillRect(x, Math.round(y / PX) * PX, PX, PX);
  }
  // rocks
  for (let i = 0; i < Math.round(w / 60); i++) {
    const rx = r() * w;
    const rw = 20 + r() * 50;
    const rh = 12 + r() * 30;
    ctx.fillStyle = "#0a1424";
    for (let yy = 0; yy < rh; yy += PX) {
      const half = rw * Math.sqrt(1 - (yy / rh) ** 2) * 0.5;
      ctx.fillRect(Math.round((rx - half) / PX) * PX, Math.round((262 - yy) / PX) * PX, Math.round((half * 2) / PX) * PX, PX);
    }
  }
  for (let i = 0; i < Math.round(w / 90); i++) kelp(ctx, r() * w, 260, r, "rgba(10,22,40,0.9)");
  return c;
}
