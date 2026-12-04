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

/** Flat-bottomed pixel cumulus: highlighted top edge, white body, blue-grey underside. */
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, r: () => number) {
  const cells = new Set<string>();
  const puffs = 3 + Math.floor(r() * 3);
  for (let i = 0; i < puffs; i++) {
    const cx = (i - (puffs - 1) / 2) * s * 0.8 + (r() - 0.5) * s * 0.3;
    const rad = s * (0.55 + r() * 0.5) * (i === 0 || i === puffs - 1 ? 0.75 : 1);
    for (let gy = -Math.ceil(rad / PX); gy <= 0; gy++)
      for (let gx = Math.floor((cx - rad) / PX); gx <= Math.ceil((cx + rad) / PX); gx++) {
        const dx = gx * PX - cx;
        const dy = gy * PX;
        if (dx * dx + dy * dy <= rad * rad) cells.add(`${gx},${gy}`);
      }
  }
  const ox = Math.round(x / PX) * PX;
  const oy = Math.round(y / PX) * PX;
  for (const key of cells) {
    const [gx, gy] = key.split(",").map(Number);
    const top = !cells.has(`${gx},${gy - 1}`);
    ctx.fillStyle = gy >= 0 ? "#b9d6ea" : gy === -1 ? "#d7ebf7" : top ? "#ffffff" : "#eef7fd";
    ctx.fillRect(ox + gx * PX, oy + gy * PX, PX, PX);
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
  // pixel sun: halo ring, rim, face, highlight
  const disc = (rad: number, col: string, dx = 0, dy = 0) => {
    ctx.fillStyle = col;
    for (let yy = -rad; yy <= rad; yy += PX) {
      const half = Math.sqrt(Math.max(0, rad * rad - yy * yy));
      ctx.fillRect(Math.round((sx + dx - half) / PX) * PX, Math.round((sy + dy + yy) / PX) * PX, Math.round((half * 2) / PX) * PX, PX);
    }
  };
  disc(34, "rgba(255,240,190,.35)");
  disc(25, "#ffd166");
  disc(21, "#ffe08a");
  disc(9, "#fff6d6", -7, -7);

  // far haze clouds, then nearer ones
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = 0.55;
    cloud(ctx, r() * w, h * (0.78 + r() * 0.18), 10 + r() * 8, r);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 8; i++) cloud(ctx, r() * w, h * (0.2 + r() * 0.65), 14 + r() * 18, r);

  // fishing boat on the water line
  const bx = Math.round(w * 0.3 / PX) * PX;
  const by = h - 4;
  const box = (x: number, y: number, bw: number, bh: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(bx + x, by + y, bw, bh);
  };
  box(-20, -8, 40, 4, "#2a3d5e");
  box(-16, -4, 32, 4, "#1b2a44");
  box(-20, -10, 40, 2, "#e8f1ff");
  box(-8, -20, 14, 10, "#e8f1ff");
  box(-8, -20, 14, 2, "#ff5d8f");
  box(-5, -16, 3, 3, "#1b2a44");
  box(1, -16, 3, 3, "#1b2a44");
  box(-1, -40, 2, 20, "#1b2a44");
  box(-10, -40, 9, 6, "#ff5d8f");
  box(-10, -40, 9, 2, "#ff8fb0");
  return c;
}

/** Swaying kelp stalk with drooping leaf blades and a faint lit edge. */
function kelp(ctx: CanvasRenderingContext2D, x: number, h: number, r: () => number, col: string, rim = "rgba(40,80,120,0.55)") {
  const sway = 6 + r() * 10;
  const phase = r() * 6;
  const period = h / (1 + Math.floor(r() * 2));
  const leafEvery = 6 + Math.floor(r() * 4);
  for (let y = 0; y < h; y += PX) {
    const cx = Math.round((x + Math.sin((y / period) * Math.PI * 2 + phase) * sway) / PX) * PX;
    ctx.fillStyle = col;
    ctx.fillRect(cx, y, PX * 2, PX);
    ctx.fillStyle = rim;
    ctx.fillRect(cx, y, PX / 2, PX);
    const step = y / PX;
    if (step % leafEvery === 0) {
      const dir = (step / leafEvery) % 2 === 0 ? 1 : -1;
      const len = 4 + Math.floor(r() * 4);
      for (let k = 0; k < len; k++) {
        const lx = cx + (dir > 0 ? PX * 2 : -PX) + dir * k * PX;
        const ly = y + Math.round((k * k) / len) * PX;
        ctx.fillStyle = col;
        ctx.fillRect(lx, ly, PX, PX * 2);
        if (k < len - 1) {
          ctx.fillStyle = rim;
          ctx.fillRect(lx, ly, PX, PX / 2);
        }
      }
    }
  }
}

/** Branching pixel coral growing upward from (x, y). */
function coral(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, col: string, tip: string, r: () => number) {
  const branch = (bx: number, by: number, len: number, dir: number, depth: number) => {
    let cx = bx;
    let cy = by;
    for (let i = 0; i < len; i++) {
      cy -= PX;
      if (r() < 0.35) cx += dir * PX;
      ctx.fillStyle = i === len - 1 ? tip : col;
      ctx.fillRect(Math.round(cx / PX) * PX, Math.round(cy / PX) * PX, PX * (depth === 0 ? 2 : 1), PX);
      if (depth < 2 && i > 1 && r() < 0.22) branch(cx, cy, Math.max(2, len - i - 1), r() < 0.5 ? -1 : 1, depth + 1);
    }
  };
  for (let k = 0; k < 3; k++) branch(x + (k - 1) * PX * 2, y, size, k - 1 || (r() < 0.5 ? -1 : 1), 0);
}

/** Round sponge / brain coral mound. */
function mound(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, col: string, spot: string) {
  for (let yy = 0; yy < rad; yy += PX) {
    const half = Math.sqrt(rad * rad - yy * yy);
    ctx.fillStyle = col;
    ctx.fillRect(Math.round((x - half) / PX) * PX, Math.round((y - yy) / PX) * PX, Math.round((half * 2) / PX) * PX, PX);
    ctx.fillStyle = spot;
    if ((yy / PX) % 2 === 1) ctx.fillRect(Math.round((x - half / 2) / PX) * PX, Math.round((y - yy) / PX) * PX, PX, PX);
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
    // dim coral clinging to the walls
    for (let i = 0; i < 4; i++) {
      const left = i % 2 === 0;
      const x = left ? w * (0.06 + r() * 0.06) : w * (0.88 - r() * 0.06);
      coral(ctx, x, (i + 0.5) * (h / 4), 6 + Math.floor(r() * 5), "rgba(80,30,60,0.9)", "rgba(150,60,100,0.9)", r);
    }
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
  // deep-sea coral and sponges along the seabed
  for (let i = 0; i < Math.round(w / 70); i++) {
    const x = r() * w;
    const y = 262 + Math.sin(x / 90) * 18;
    if (r() < 0.55) coral(ctx, x, y, 5 + Math.floor(r() * 6), "#3a1830", ["#ff5d8f", "#9d7bff", "#ff9f43"][i % 3], r);
    else mound(ctx, x, y, 10 + r() * 10, "#16304a", "#2a5a78");
  }
  // a hydrothermal vent with a warm glow
  const vx = w * 0.7;
  const glow = ctx.createRadialGradient(vx, 200, 4, vx, 200, 120);
  glow.addColorStop(0, "rgba(255,140,80,0.35)");
  glow.addColorStop(1, "rgba(255,140,80,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(vx - 120, 80, 240, 240);
  ctx.fillStyle = "#0a1424";
  for (let yy = 0; yy < 70; yy += PX) {
    const half = 6 + (yy / 70) * 14;
    ctx.fillRect(Math.round((vx - half) / PX) * PX, 262 - yy, Math.round((half * 2) / PX) * PX, PX);
  }
  ctx.fillStyle = "#ff9f43";
  ctx.fillRect(Math.round(vx / PX) * PX - PX, 262 - 72, PX * 2, PX);
  return c;
}
