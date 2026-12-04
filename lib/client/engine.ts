// The descent engine: draws the ocean on two canvases, moves the camera, and
// plays the sink/land effects for each answer. React drives it through the
// methods returned by createDescentEngine.

import { TIERS, TIER_IDS, type TierId } from "@/lib/game/tiers";
import { character } from "@/lib/game/characters";
import { sfx } from "./audio";
import { getPrefs, subscribePrefs } from "./prefs";
import { makeBand, makeFloor, makeSky } from "./scenery";
import { sprite } from "./sprites";

export type Plunge = {
  answerText: string;
  tier: TierId | null;
  points: number;
  newScore: number;
  sub: string;
};

export type Restored = Omit<Plunge, "newScore">;

export type EngineOptions = {
  tagline?: string;
  subline?: string;
  surfaceNote?: string;
};

export type DescentEngine = ReturnType<typeof createDescentEngine>;

const DEPTH_STOPS: [number, string][] = [
  [0, "#1d5580"],
  [150, "#123a5e"],
  [350, "#0b1526"],
  [800, "#081020"],
  [1400, "#050a14"],
  [2600, "#03070f"],
  [5200, "#02050b"],
];

const AMBIENT: [number, string, "L" | "R", boolean?][] = [
  [60, "light begins to fade", "L"],
  [200, "most sunlight stops here", "R"],
  [332, "deepest scuba dive ever — 332m", "R"],
  [385, "sperm whales hunt below here", "L"],
  [535, "emperor penguins dive this deep", "R"],
  [660, "pressure: 67x the surface", "L"],
  [800, "siphonophore drift zone", "R"],
  [1040, "THE MIDNIGHT ZONE", "L", true],
  [1240, "anglerfish territory", "R"],
  [1550, "sperm whales duel giant squid here", "L"],
  [1850, "giant squid territory", "R"],
  [2150, "colossal squid eyes: football-sized", "L"],
  [2500, "the water is 2°C and utterly black", "R"],
  [3000, "THE ABYSSAL ZONE", "L", true],
  [3800, "the Titanic rests here — 3,800m", "R"],
  [4400, "cusk eels patrol the plain", "L"],
  [4900, "the abyssal plain stretches out", "R"],
  [5500, "deeper than most submarines survive", "L"],
  [6000, "THE HADAL ZONE", "R", true],
  [6500, "named for Hades. fitting.", "L"],
  [7000, "the trench floor — a perfect dive ends here", "R", true],
];

/** Per-tier fall duration and easing. */
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const FALL: Record<TierId, { dur: number; ease: (t: number) => number }> = {
  plankton: { dur: 3400, ease: (t) => -(Math.cos(Math.PI * t) - 1) / 2 },
  tooclever: { dur: 3000, ease: easeInOutCubic },
  schooler: { dur: 3000, ease: easeInOutCubic },
  rare: { dur: 3400, ease: easeInOutCubic },
  deepcut: { dur: 4300, ease: easeInOutCubic },
  krillion: { dur: 4600, ease: easeInOutCubic },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function seaColor(d: number, alpha = 1): string {
  if (d <= DEPTH_STOPS[0][0]) return withAlpha(hexRgb(DEPTH_STOPS[0][1]), alpha);
  for (let i = 0; i < DEPTH_STOPS.length - 1; i++) {
    const [d0, c0] = DEPTH_STOPS[i];
    const [d1, c1] = DEPTH_STOPS[i + 1];
    if (d <= d1) {
      const t = (d - d0) / (d1 - d0);
      const a = hexRgb(c0);
      const b = hexRgb(c1);
      return withAlpha([0, 1, 2].map((k) => Math.round(lerp(a[k], b[k], t))), alpha);
    }
  }
  return withAlpha(hexRgb(DEPTH_STOPS[DEPTH_STOPS.length - 1][1]), alpha);
}
function withAlpha([r, g, b]: number[], a: number) {
  return a === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
}

type Mode = "intro" | "descend" | "round" | "plunge" | "landed" | "finale";
type Tween = { t0: number; dur: number; ease: (t: number) => number; upd: (v: number) => void; done?: () => void };
type Bubble = { x: number; d: number; r: number; vd: number; wob: number; life: number; col: string };
type Spark = { x: number; d: number; vx: number; vd: number; r: number; life: number; t: number; color: string };
type Ink = { x: number; d: number; vx: number; vd: number; r: number; life: number; t: number };
type Mote = { x: number; y: number; par: number; r: number; a: number; ph: number };
type TierLine = { d: number; el: HTMLDivElement; tier: TierId; passed: boolean };
type SwarmKrill = { ang: number; rad: number; w: number; ph: number; s: number };

export function createDescentEngine(host: HTMLElement, opts: EngineOptions = {}) {
  let W = host.clientWidth || innerWidth;
  let H = host.clientHeight || innerHeight;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const centerX = () => W / 2 - (W < 700 ? 24 : 0);
  let cardGap = W < 700 ? 175 : 210;
  const cardOffset = () => (H / 2 - cardGap) / 2;
  const audio = sfx();
  audio.arm();

  host.innerHTML = `
    <div class="ds-stage">
      <canvas class="ds-sea"></canvas>
      <div class="ds-world">
        <div class="ds-surface">
          <div class="ds-title"></div>
          <div class="ds-tagline"></div>
          <div class="ds-subline"></div>
        </div>
        <canvas class="ds-floor"></canvas>
      </div>
      <canvas class="ds-fore"></canvas>
      <div class="ds-dim"></div>
      <div class="ds-vignette"></div>
      <div class="ds-edge"></div>
      <div class="ds-flash"></div>
      <div class="ds-hud">
        <div class="ds-pod ds-px"><div class="label">DEPTH</div><div class="ds-depth-num">0m</div></div>
        <div class="ds-hud-mid"><div class="ds-dots"></div><div class="ds-prompt-count">SURFACE</div></div>
        <div class="ds-pod ds-px ds-score-pod"><div class="label">SCORE</div><div class="ds-score-num">0</div></div>
      </div>
      <div class="ds-mascot" title="a friend">
        <span class="ds-mascot-sprite"><img alt="krill"></span>
        <span class="ds-blub">blub!</span>
      </div>
      <div class="ds-crt"></div>
      <button class="ds-mute" type="button"></button>
    </div>`;

  const q = <T extends Element>(s: string) => host.querySelector(s) as T;
  const stage = q<HTMLDivElement>(".ds-stage");
  const seaCanvas = q<HTMLCanvasElement>(".ds-sea");
  const foreCanvas = q<HTMLCanvasElement>(".ds-fore");
  const sea = seaCanvas.getContext("2d")!;
  const fore = foreCanvas.getContext("2d")!;
  const world = q<HTMLDivElement>(".ds-world");
  const dim = q<HTMLDivElement>(".ds-dim");
  const edge = q<HTMLDivElement>(".ds-edge");
  const flashEl = q<HTMLDivElement>(".ds-flash");
  const crt = q<HTMLDivElement>(".ds-crt");
  const vignette = q<HTMLDivElement>(".ds-vignette");
  const mascot = q<HTMLDivElement>(".ds-mascot");
  const mascotImg = mascot.querySelector("img")!;
  const blub = q<HTMLSpanElement>(".ds-blub");
  const depthNum = q<HTMLDivElement>(".ds-depth-num");
  const scoreNum = q<HTMLDivElement>(".ds-score-num");
  const dots = q<HTMLDivElement>(".ds-dots");
  const promptCount = q<HTMLDivElement>(".ds-prompt-count");
  const floor = q<HTMLCanvasElement>(".ds-floor");
  const muteBtn = q<HTMLButtonElement>(".ds-mute");

  let buddy = character(getPrefs().character);
  let lowPower = getPrefs().lowPower;
  const hexA = (hex: string, a: number) => {
    const n = parseInt(hex.slice(1, 7), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  function dressMascot() {
    mascotImg.src = sprite(buddy.sprite, gold);
    mascot.style.setProperty("--dsm-color", buddy.color);
    mascot.style.setProperty("--dsm-glow", hexA(buddy.color, 0.7));
    mascot.style.setProperty("--dsm-shadow", hexA(buddy.color, 0.45));
    blub.textContent = buddy.blub;
  }
  const unsubPrefs = subscribePrefs(() => {
    const p = getPrefs();
    lowPower = p.lowPower;
    needsResize = true;
    if (p.character !== buddy.id) {
      buddy = character(p.character);
      dressMascot();
    }
  });

  // ---------- surface title ----------
  const title = q<HTMLDivElement>(".ds-title");
  "KRILLION".split("").forEach((ch, i) => {
    const s = document.createElement("span");
    s.textContent = ch;
    s.style.animationDelay = `${0.18 * i}s`;
    title.appendChild(s);
  });
  q<HTMLDivElement>(".ds-surface").style.top = "-336px";
  q<HTMLDivElement>(".ds-tagline").textContent = opts.tagline ?? "THE DAILY DIVE";
  q<HTMLDivElement>(".ds-subline").textContent =
    opts.subline ?? "7 prompts · 25 seconds each · rarer answers sink deeper";
  if (opts.surfaceNote) {
    const n = document.createElement("div");
    n.className = "ds-surface-note";
    n.textContent = opts.surfaceNote;
    q<HTMLDivElement>(".ds-surface").appendChild(n);
  }
  floor.style.top = "14020px";
  for (let i = 0; i < 7; i++) dots.appendChild(document.createElement("i"));

  for (const [d, text, side, major] of AMBIENT) {
    const el = document.createElement("div");
    el.className = `ds-amb ${side}${major ? " major" : ""}`;
    el.innerHTML = side === "L" ? `<span class="dash">──</span> ` : "";
    el.append(text);
    if (side === "R") el.insertAdjacentHTML("beforeend", ` <span class="dash">──</span>`);
    el.style.top = `${2 * d - 9}px`;
    world.appendChild(el);
  }

  // ---------- mute button ----------
  const speaker = '<path d="M2 6h3l4-4v12l-4-4H2z"/>';
  const ON = `<svg viewBox="0 0 20 16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${speaker}<rect x="11" y="6" width="2" height="4"/><rect x="15" y="3" width="2" height="10"/></svg>`;
  const OFF = `<svg viewBox="0 0 20 16" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${speaker}<rect x="11" y="5" width="2" height="2"/><rect x="13" y="7" width="2" height="2"/><rect x="15" y="9" width="2" height="2"/><rect x="15" y="5" width="2" height="2"/><rect x="11" y="9" width="2" height="2"/></svg>`;
  const syncMute = () => {
    const m = audio.isMuted();
    muteBtn.innerHTML = m ? OFF : ON;
    muteBtn.setAttribute("aria-label", m ? "turn sound on" : "turn sound off");
    muteBtn.setAttribute("aria-pressed", m ? "true" : "false");
    muteBtn.classList.toggle("off", m);
  };
  syncMute();
  const unsubMute = audio.subscribe(syncMute);
  const onMute = () => audio.toggleMuted();
  muteBtn.addEventListener("click", onMute);

  // ---------- backdrops ----------
  let sky: HTMLCanvasElement | null = null;
  let bands: Record<"top" | "mid" | "trench", HTMLCanvasElement> | null = null;
  let backdropWidth = 0;
  function buildBackdrops() {
    if (backdropWidth === W) return;
    backdropWidth = W;
    sky = makeSky(W);
    bands = { top: makeBand("top", W), mid: makeBand("mid", W), trench: makeBand("trench", W) };
    const f = makeFloor(W);
    floor.width = f.width;
    floor.height = f.height;
    floor.getContext("2d")!.drawImage(f, 0, 0);
  }

  // ---------- sizing ----------
  let dpr = 1;
  const motes: Mote[] = [];
  const foreMotes: Mote[] = [];
  let needsResize = true;
  function resize() {
    needsResize = false;
    W = host.clientWidth || innerWidth;
    H = host.clientHeight || innerHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [seaCanvas, foreCanvas]) {
      c.width = Math.floor(W * dpr);
      c.height = Math.floor(H * dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    sea.setTransform(dpr, 0, 0, dpr, 0, 0);
    fore.setTransform(dpr, 0, 0, dpr, 0, 0);
    sea.imageSmoothingEnabled = false;
    fore.imageSmoothingEnabled = false;
    buildBackdrops();
    const area = Math.min((W * H) / 304500, 2.4) * (lowPower ? 0.4 : 1);
    const back = Math.round(70 * area);
    const front = Math.round(26 * area);
    motes.length = Math.min(motes.length, back);
    foreMotes.length = Math.min(foreMotes.length, front);
    while (motes.length < back)
      motes.push({ x: Math.random() * W, y: Math.random() * H, par: 0.35 + Math.random() * 0.5, r: 0.6 + Math.random() * 1.4, a: 0.12 + Math.random() * 0.25, ph: Math.random() * 9 });
    while (foreMotes.length < front)
      foreMotes.push({ x: Math.random() * W, y: Math.random() * H, par: 1.15 + Math.random() * 0.45, r: 1 + Math.random() * 1.8, a: 0.18 + Math.random() * 0.3, ph: Math.random() * 9 });
  }
  const onResize = () => (needsResize = true);
  addEventListener("resize", onResize);
  const ro = new ResizeObserver(() => {
    if (host.clientWidth !== W || host.clientHeight !== H) needsResize = true;
  });
  ro.observe(host);
  const font = getComputedStyle(host).fontFamily || "monospace";

  // ---------- camera & state ----------
  let target = -45; // where the camera wants to be (metres)
  let smooth = -45;
  let cam = -45;
  let camPrev = -45;
  const jumpTo = (d: number) => (target = smooth = cam = camPrev = d);
  const screenY = (d: number) => (d - cam) * 2 + H / 2;
  const depthAt = (y: number) => cam + (y - H / 2) / 2;

  const tweens: Tween[] = [];
  const tween = (dur: number, ease: Tween["ease"], upd: Tween["upd"], done?: () => void) =>
    tweens.push({ t0: performance.now(), dur, ease, upd, done });

  let mode: Mode = "intro";
  let round = 0;
  let shownDepth = 0;
  let score = 0;
  let chipDepth = 0;
  let chipWobble = 0;
  let chipFalling = false;
  let fallingTier: TierId | "miss" | null = null;
  let card: HTMLDivElement | null = null;
  let landedDepth = 0; // depth of the last landing
  let roundDepth = 0; // depth the current round's card sits at
  let tierLines: TierLine[] | null = null;
  let destroyed = false;
  let lastTick = -1;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));

  function syncHud() {
    Array.from(dots.children).forEach((el, i) => {
      el.className = i < round ? "done" : i === round && mode !== "intro" && round < 7 ? "cur" : "";
    });
    promptCount.textContent = mode === "intro" ? "SURFACE" : round >= 7 ? "DIVE COMPLETE" : `PROMPT ${Math.min(round + 1, 7)} OF 7`;
  }

  function countScore(to: number, slam: boolean) {
    const from = score;
    score = to;
    const dur = slam ? 1100 : 700;
    const t0 = performance.now();
    const step = (now: number) => {
      if (destroyed) return;
      const p = Math.min((now - t0) / dur, 1);
      const e = 1 - Math.pow(1 - p, 4);
      scoreNum.textContent = String(Math.round(from + (to - from) * (slam && e < 0.9 ? e * 1.06 : e)));
      if (p < 1) requestAnimationFrame(step);
      else {
        scoreNum.textContent = String(to);
        if (slam) {
          scoreNum.classList.add("slam");
          setTimeout(() => scoreNum.classList.remove("slam"), 520);
        }
      }
    };
    requestAnimationFrame(step);
  }

  function clearTierLines(instant = false) {
    if (!tierLines) return;
    for (const t of tierLines) {
      if (instant) t.el.remove();
      else {
        t.el.style.transition = "opacity .6s";
        t.el.style.opacity = "0";
        setTimeout(() => t.el.remove(), 650);
      }
    }
    tierLines = null;
  }

  function makeCard(r: number, text: string, depth: number, delay = 0) {
    card?.remove();
    const el = document.createElement("div");
    el.className = "ds-card ds-px";
    el.style.top = `${2 * depth}px`;
    if (delay) el.style.animationDelay = `${delay}s`;
    el.innerHTML = `<div class="rnd">PROMPT ${r + 1} OF 7</div><div class="prompt"></div><div class="hint">▼ rarer answers sink deeper ▼</div>`;
    el.querySelector(".prompt")!.textContent = text;
    world.appendChild(el);
    card = el;
    fitCard();
    return el;
  }

  function fitCard() {
    if (!card) return;
    const dock = host.parentElement?.querySelector<HTMLElement>(".ds-dock");
    const dockTop = dock?.offsetTop ?? H;
    cardGap = Math.max(8, Math.min(W < 700 ? 175 : 210, (dockTop - card.offsetHeight) / 2));
  }

  function makeLanded(p: Restored, depth: number) {
    if (p.tier && tierLines) {
      for (const t of tierLines)
        if (t.tier === p.tier) {
          t.el.style.transition = "opacity .5s";
          t.el.style.opacity = "0";
        }
    }
    const el = document.createElement("div");
    el.className = `ds-landed${p.tier ? "" : " miss"}`;
    el.style.top = `${2 * depth}px`;
    el.style.setProperty("--tc", p.tier ? `var(--tier-${p.tier})` : "var(--tier-miss)");
    if (p.tier) {
      const img = document.createElement("img");
      img.className = "icon";
      img.src = sprite(p.tier);
      img.alt = "";
      el.appendChild(img);
    }
    const name = document.createElement("div");
    name.className = "tname";
    name.textContent = p.tier ? TIERS[p.tier].name.toUpperCase() : "NOTHING LANDED";
    const ans = document.createElement("div");
    ans.className = "tans";
    ans.textContent = p.answerText ? `“${p.answerText}”` : "—";
    const pts = document.createElement("div");
    pts.className = "tpts";
    pts.innerHTML = `<b>+${p.points} PTS</b>${p.points > 0 ? ` · sink ${(p.points * 10).toLocaleString()}m` : ""}`;
    const sub = document.createElement("div");
    sub.className = "tsub";
    sub.textContent = p.sub;
    el.append(name, ans, pts, sub);
    world.appendChild(el);
    return el;
  }

  const shake = () => {
    stage.classList.remove("ds-shake");
    void stage.offsetWidth;
    stage.classList.add("ds-shake");
  };
  const zap = () => {
    crt.classList.remove("zap");
    void crt.offsetWidth;
    crt.classList.add("zap");
  };
  function flash(color: string, times: number, ms: number) {
    let n = 0;
    const once = () => {
      flashEl.style.transition = "none";
      flashEl.style.background = color;
      flashEl.style.opacity = ".42";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          flashEl.style.transition = `opacity ${ms}ms ease-out`;
          flashEl.style.opacity = "0";
        }),
      );
      if (++n < times) later(once, ms * 2.1);
    };
    once();
  }
  function spotlight(x: number, y: number, r = 66) {
    dim.style.background = `radial-gradient(circle at ${x}px ${y}px, transparent ${r}px, rgba(2,4,10,.72) ${r + 90}px, rgba(2,4,10,.96) ${r + 260}px)`;
  }

  // ---------- mascot ----------
  let gold = false;
  let mascotX = -120;
  let mascotY = 300;
  let mascotRot = 0;
  let perchEl: HTMLElement | null = null;
  let orbit: { x: number; d: number } | null = null;
  let lastBubble = 0;
  let lastGlint = 0;
  let poseTimer: ReturnType<typeof setTimeout> | null = null;

  function pose(cls: string | null, ms?: number) {
    mascotImg.classList.remove("celebrate", "faint", "sad", "roll", "dart", "jet", "chomp", "punch");
    void mascotImg.offsetWidth;
    if (cls) mascotImg.classList.add(cls);
    if (poseTimer) clearTimeout(poseTimer);
    if (cls && ms) poseTimer = setTimeout(() => mascotImg.classList.remove(cls), ms);
  }
  function setGold(on: boolean, quiet = true) {
    gold = on;
    mascotImg.src = sprite(buddy.sprite, on);
    mascot.classList.toggle("gold", on);
    if (on && !quiet) {
      mascot.classList.remove("gilding");
      void mascot.offsetWidth;
      mascot.classList.add("gilding");
      later(() => mascot.classList.remove("gilding"), 1200);
      burst(mascotX, mascotY, "#ffd166", 16, 0.7);
      for (let i = 0; i < 12; i++) {
        sparks.push({ x: mascotX + rand(-18, 18), d: depthAt(mascotY + rand(-18, 18)), vx: rand(-24, 24), vd: rand(-8, 20) / 2, r: 1.6 + Math.random() * 2.6, life: 0.5 + Math.random() * 0.7, t: 0, color: ["#ffd166", "#ffe9a8", "#ff5d8f", "#4de3ff"][(Math.random() * 4) | 0] });
      }
    }
    if (!on) mascot.classList.remove("gilding");
  }
  function unperch() {
    perchEl = null;
    mascot.classList.remove("perched");
  }
  const onPoke = () => {
    audio.play("blub");
    pose(buddy.poke, buddy.pokeMs);
    blub.classList.remove("show");
    void blub.offsetWidth;
    blub.classList.add("show");
    for (let i = 0; i < 6; i++) bubble(mascotX + rand(-16, 26), mascotY - 16, 1 + Math.random() * 3);
    burst(mascotX, mascotY, gold ? "#ffd166" : buddy.color, 10, 0.5);
  };
  mascot.addEventListener("click", onPoke);

  // ---------- particles ----------
  const bubbles: Bubble[] = [];
  const sparks: Spark[] = [];
  const ink: Ink[] = [];
  function bubble(x: number, y: number, r: number, col = "200,235,255") {
    if (bubbles.length > 90) return;
    bubbles.push({ x: x + rand(-3, 3), d: depthAt(y), r, vd: 14 + Math.random() * 18, wob: Math.random() * 9, life: 4, col });
  }
  function slowBubble(x: number, y: number) {
    bubble(x, y, 1.2 + Math.random() * 1.8, "143,163,196");
    const b = bubbles[bubbles.length - 1];
    if (b) b.vd = 5 + Math.random() * 6;
  }
  function burst(x: number, y: number, color: string, n: number, power: number) {
    const d = depthAt(y);
    for (let i = 0; i < n && sparks.length < 260; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (30 + Math.random() * 130) * power;
      sparks.push({ x, d, vx: Math.cos(a) * v, vd: (Math.sin(a) * v) / 2, r: 1.5 + Math.random() * 2.5, life: 0.6 + Math.random() * 0.8, t: 0, color });
    }
  }
  function inkCloud(x: number, y: number, n: number) {
    const d = depthAt(y);
    for (let i = 0; i < n && ink.length < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(6, 60);
      ink.push({ x, d, vx: Math.cos(a) * v, vd: (Math.sin(a) * v) / 2, r: rand(12, 44), life: rand(1.2, 2.2), t: 0 });
    }
  }
  const onPointer = (ev: PointerEvent) => {
    if (reducedMotion || lowPower || cam <= 550 || sparks.length >= 250) return;
    const rect = host.getBoundingClientRect();
    sparks.push({ x: ev.clientX - rect.left + rand(-6, 6), d: depthAt(ev.clientY - rect.top) + rand(-4, 4), vx: rand(-14, 14), vd: rand(-10, 10) / 2, r: 1.6, life: 0.9, t: 0, color: "#4de3ff" });
  };
  host.addEventListener("pointermove", onPointer);

  // krill swarm around a One in a Krillion
  let swarm: SwarmKrill[] | null = null;
  let swarmMode: "follow" | "hold" | null = null;
  let swarmSpread = 0;
  let swarmAt: { x: number; d: number } | null = null;

  // ambient wanderers
  const wanderers = Array.from({ length: 4 }, () => ({
    x: Math.random() * W,
    dOff: rand(-180, 180),
    sp: rand(14, 34) * (Math.random() < 0.5 ? -1 : 1),
    s: rand(7, 14),
    ph: Math.random() * 9,
  }));
  const krillImg = new Image();
  krillImg.src = sprite("krill");
  const schoolerImg = new Image();
  schoolerImg.src = sprite("schooler");

  function fishShape(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number) {
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.45, 0, 0, 7);
    ctx.moveTo(x - dir * s, y);
    ctx.lineTo(x - dir * s * 1.7, y - s * 0.5);
    ctx.lineTo(x - dir * s * 1.7, y + s * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  const visible = (d: number, pad: number) => {
    const y = screenY(d);
    return y > -pad && y < H + pad;
  };

  // ---------- drawing ----------
  function drawBand(img: HTMLCanvasElement, d0: number, d1: number, alpha: number) {
    const y0 = screenY(d0);
    const y1 = screenY(d1);
    if (y1 < -60 || y0 > H + 60) return;
    const th = img.height;
    sea.save();
    sea.globalAlpha = alpha;
    sea.beginPath();
    sea.rect(0, y0, W, y1 - y0);
    sea.clip();
    const start = y0 + Math.floor(Math.max(0, -y0) / th) * th;
    for (let y = start; y < Math.min(y1, H); y += th) sea.drawImage(img, 0, y, W, th + 1);
    sea.restore();
    if (y0 > -150 && y0 < H) {
      const g = sea.createLinearGradient(0, y0, 0, y0 + 150);
      g.addColorStop(0, seaColor(d0, alpha));
      g.addColorStop(1, seaColor(d0, 0));
      sea.fillStyle = g;
      sea.fillRect(0, y0, W, 150);
    }
    if (y1 > 0 && y1 < H + 150) {
      const g = sea.createLinearGradient(0, y1 - 150, 0, y1);
      g.addColorStop(0, seaColor(d1, 0));
      g.addColorStop(1, seaColor(d1, alpha));
      sea.fillStyle = g;
      sea.fillRect(0, y1 - 150, W, 150);
    }
  }

  function drawSea(time: number, dt: number) {
    const g = sea.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, seaColor(Math.max(0, cam - H / 4)));
    g.addColorStop(0.5, seaColor(Math.max(0, cam)));
    g.addColorStop(1, seaColor(Math.max(0, cam + H / 4)));
    sea.fillStyle = g;
    sea.fillRect(0, 0, W, H);
    if (bands) {
      drawBand(bands.top, 40, 470, 0.45);
      drawBand(bands.mid, 480, 2620, 0.5);
      drawBand(bands.trench, 2950, 7060, 0.55);
    }

    // shafts of sunlight fanning down from the surface
    const rayTop = screenY(0);
    const rayBottom = screenY(380);
    if (rayBottom > 0 && rayTop < H) {
      for (let i = 0; i < 6; i++) {
        const x = ((i + 0.5) / 6) * W + Math.sin(time * 0.25 + i * 1.7) * 30;
        const a = (0.05 + 0.03 * Math.sin(time * 0.6 + i)) * (lowPower ? 0.6 : 1);
        const g2 = sea.createLinearGradient(0, rayTop, 0, rayBottom);
        g2.addColorStop(0, `rgba(190,235,255,${a})`);
        g2.addColorStop(1, "rgba(190,235,255,0)");
        sea.fillStyle = g2;
        sea.beginPath();
        sea.moveTo(x - 14, rayTop);
        sea.lineTo(x + 14, rayTop);
        sea.lineTo(x + 70 + i * 6, rayBottom);
        sea.lineTo(x - 20 + i * 6, rayBottom);
        sea.closePath();
        sea.fill();
      }
    }

    const surf = screenY(0);
    if (surf > -40) {
      if (sky) {
        const top = surf + 6 - sky.height;
        if (top > 0) {
          sea.fillStyle = "#81cbe8";
          sea.fillRect(0, 0, W, top + 1);
        }
        sea.drawImage(sky, 0, top);
      }
      const wave = (x: number) => surf + 3 * Math.sin(0.02 * x + 1.6 * time) + 2.4 * Math.sin(0.011 * x - time);
      sea.beginPath();
      sea.moveTo(0, surf);
      for (let x = 0; x <= W; x += 8) sea.lineTo(x, wave(x));
      sea.lineTo(W, surf + 30);
      sea.lineTo(0, surf + 30);
      sea.closePath();
      sea.fillStyle = seaColor(0);
      sea.fill();
      sea.beginPath();
      for (let x = 0; x <= W; x += 8) (x === 0 ? sea.moveTo : sea.lineTo).call(sea, x, wave(x));
      sea.strokeStyle = "rgba(232,241,255,.6)";
      sea.lineWidth = 2;
      sea.stroke();
    }

    const shift = (cam - camPrev) * 2;
    for (const m of motes) {
      m.y -= shift * m.par - 7.2 * dt;
      m.x += 9 * Math.sin(0.6 * time + m.ph) * dt;
      if (m.y > H + 10) m.y -= H + 20;
      if (m.y < -10) m.y += H + 20;
      if (m.x > W + 10) m.x = -10;
      if (m.x < -10) m.x = W + 10;
      sea.fillStyle = `rgba(200,220,255,${m.a})`;
      sea.fillRect(m.x, m.y, m.r, m.r);
    }

    // creatures
    const t = reducedMotion ? 0 : time;
    const silhouette = "rgba(4,9,18,0.85)";
    if (visible(85, 80)) {
      sea.fillStyle = silhouette;
      for (let i = 0; i < 9; i++) fishShape(sea, ((26 * t + 46 * i + i * i * 7) % (W + 360)) - 180, screenY(85) + 12 * Math.sin(2 * t + i) + (i % 3) * 14, 8, 1);
    }
    if (visible(800, 120)) {
      for (let i = 0; i < 22; i++) {
        const x = 0.12 * W + 0.034 * W * i;
        const y = screenY(800) + 22 * Math.sin(0.7 * t + 0.55 * i);
        const a = 0.25 + 0.2 * Math.sin(3 * t + i);
        sea.fillStyle = `rgba(77,227,255,${Math.max(0.06, a)})`;
        sea.beginPath();
        sea.arc(x, y, 2.2, 0, 7);
        sea.fill();
      }
    }
    if (visible(980, 80)) {
      for (let i = 0; i < 6; i++) {
        const x = ((14 * t + 110 * i) % (W + 200)) - 100;
        const y = screenY(980) + 20 * Math.sin(t + 2 * i) + 8 * i;
        sea.fillStyle = silhouette;
        fishShape(sea, x, y, 5, -1);
        sea.fillStyle = `rgba(232,241,255,${0.25 + 0.25 * Math.sin(5 * t + i)})`;
        sea.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    if (visible(3800, 160)) {
      // a wreck on its side
      sea.fillStyle = "rgba(4,9,18,0.9)";
      sea.save();
      sea.translate(0.5 * W, screenY(3800));
      sea.rotate(0.06);
      sea.fillRect(-110, -8, 140, 22);
      sea.beginPath();
      sea.moveTo(-110, -8);
      sea.lineTo(-132, 14);
      sea.lineTo(-110, 14);
      sea.closePath();
      sea.fill();
      for (let i = 0; i < 3; i++) sea.fillRect(-92 + 34 * i, -22, 8, 14);
      sea.fillRect(58, -4, 60, 18);
      sea.restore();
    }
    if (visible(4400, 80)) {
      for (let i = 0; i < 8; i++) {
        const x = (0.13 * i + 0.05) * W + 14 * Math.sin(0.8 * t + 2 * i);
        const y = screenY(4400) + 18 * Math.sin(1.3 * t + i) + (i % 3) * 10;
        sea.fillStyle = `rgba(255,93,143,${0.15 + 0.2 * Math.sin(4 * t + 3 * i)})`;
        sea.fillRect(x, y, 2, 2);
      }
    }
    sea.fillStyle = "rgba(4,9,18,0.7)";
    for (const f of wanderers) {
      f.x += f.sp * dt;
      if (f.sp > 0 && f.x > W + 60) {
        f.x = -60;
        f.dOff = rand(-200, 200);
      }
      if (f.sp < 0 && f.x < -60) {
        f.x = W + 60;
        f.dOff = rand(-200, 200);
      }
      if (cam + f.dOff > 20) fishShape(sea, f.x, screenY(cam + f.dOff) + 10 * Math.sin(time + f.ph), f.s, Math.sign(f.sp));
    }
  }

  function drawFore(time: number, dt: number) {
    fore.clearRect(0, 0, W, H);
    const shift = (cam - camPrev) * 2;
    for (const m of foreMotes) {
      m.y -= shift * m.par - 12 * dt;
      m.x += 13.2 * Math.sin(0.5 * time + m.ph) * dt;
      if (m.y > H + 12) m.y -= H + 24;
      if (m.y < -12) m.y += H + 24;
      if (m.x > W + 12) m.x = -12;
      if (m.x < -12) m.x = W + 12;
      fore.fillStyle = `rgba(220,235,255,${m.a})`;
      fore.fillRect(m.x, m.y, m.r, m.r);
    }

    if (chipFalling) {
      const x = centerX() + chipWobble;
      const y = screenY(chipDepth);
      const g = fore.createRadialGradient(x, y - 32, 6, x, y - 32, 80);
      g.addColorStop(0, "rgba(77,227,255,.14)");
      g.addColorStop(1, "rgba(77,227,255,0)");
      fore.fillStyle = g;
      fore.beginPath();
      fore.arc(x, y - 32, 80, 0, 7);
      fore.fill();
      if (fallingTier === "schooler" && schoolerImg.complete) {
        const escort = [[-64, -26], [-88, 10], [64, -18], [88, 18], [-40, 34], [44, 38]];
        escort.forEach(([ox, oy], i) => {
          fore.save();
          fore.translate(x + ox, y + oy + 6 * Math.sin(4 * time + i));
          fore.scale(ox > 0 ? -1 : 1, 1);
          fore.drawImage(schoolerImg, -16, -16, 32, 32);
          fore.restore();
        });
      }
    }

    if (swarm && krillImg.complete) {
      let cx: number;
      let cy: number;
      if (swarmMode === "follow" && chipFalling) {
        cx = centerX() + chipWobble;
        cy = screenY(chipDepth);
      } else if (swarmAt) {
        cx = swarmAt.x;
        cy = screenY(swarmAt.d);
      } else {
        cx = centerX();
        cy = H / 2;
      }
      const k = swarmMode === "hold" ? 0.62 : 1;
      fore.globalAlpha = Math.max(0, 0.92 - 1.15 * swarmSpread);
      for (const s of swarm) {
        const rad = s.rad * k * (1 + 7 * swarmSpread);
        const a = s.ang + time * s.w;
        const x = cx + Math.cos(a) * rad * 1.12;
        const y = cy + Math.sin(a) * rad * 0.62 + 4 * Math.sin(2.2 * time + s.ph);
        fore.save();
        fore.translate(x, y);
        fore.scale(-Math.sin(a) * s.w > 0 ? 1 : -1, 1);
        fore.drawImage(krillImg, -s.s / 2, -s.s / 2, s.s, s.s);
        fore.restore();
      }
      fore.globalAlpha = 1;
    }

    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.d -= b.vd * dt;
      b.life -= dt;
      const y = screenY(b.d);
      if (b.life <= 0 || y < -30 || y > H + 60) {
        bubbles.splice(i, 1);
        continue;
      }
      fore.strokeStyle = `rgba(${b.col},${Math.min(0.7, b.life * 0.5)})`;
      fore.lineWidth = 1.2;
      fore.beginPath();
      fore.arc(b.x + 3 * Math.sin(3 * time + b.wob), y, b.r, 0, 7);
      fore.stroke();
    }

    for (let i = ink.length - 1; i >= 0; i--) {
      const c = ink[i];
      c.t += dt;
      const p = c.t / c.life;
      if (p >= 1) {
        ink.splice(i, 1);
        continue;
      }
      c.vx *= 1 - 1.6 * dt;
      c.vd *= 1 - 1.6 * dt;
      c.x += c.vx * dt;
      c.d += c.vd * dt;
      const y = screenY(c.d);
      const r = c.r * (0.4 + p);
      fore.globalAlpha = 0.55 * (1 - p);
      const g = fore.createRadialGradient(c.x, y, 0, c.x, y, r);
      g.addColorStop(0, "rgba(60,4,14,.95)");
      g.addColorStop(1, "rgba(20,0,6,0)");
      fore.fillStyle = g;
      fore.beginPath();
      fore.arc(c.x, y, r, 0, 7);
      fore.fill();
    }
    fore.globalAlpha = 1;

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += dt;
      if (s.t > s.life) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.d += s.vd * dt;
      s.vx *= 1 - 2.4 * dt;
      s.vd *= 1 - 2.4 * dt;
      s.vd -= 8 * dt;
      fore.globalAlpha = 1 - s.t / s.life;
      fore.fillStyle = s.color;
      fore.fillRect(s.x - s.r / 2, screenY(s.d) - s.r / 2, s.r, s.r);
    }
    fore.globalAlpha = 1;

    // depth ruler on the right edge
    const rx = W - 14;
    fore.strokeStyle = "rgba(125,147,184,.55)";
    fore.lineWidth = 2;
    fore.font = `13px ${font}`;
    fore.textAlign = "right";
    const top = Math.max(0, screenY(0));
    if (top < H) {
      fore.beginPath();
      fore.moveTo(rx, top);
      fore.lineTo(rx, H);
      fore.stroke();
    }
    const youY = screenY(round > 0 ? landedDepth : -100);
    for (let d = Math.max(0, Math.floor((cam - H / 4) / 10) * 10); d <= cam + H / 4; d += 10) {
      const y = screenY(d);
      if (y < -4 || y > H + 4) continue;
      const len = d % 100 === 0 ? 16 : d % 50 === 0 ? 10 : 5;
      fore.beginPath();
      fore.moveTo(rx - len, y);
      fore.lineTo(rx, y);
      fore.stroke();
      if (d % 100 === 0 && !(round > 0 && Math.abs(y - youY) < 14)) {
        fore.fillStyle = "rgba(125,147,184,.95)";
        fore.fillText(d === 0 ? "0m" : `-${d.toLocaleString()}m`, rx - len - 5, y + 4);
      }
    }
    if (round > 0 && youY > -20 && youY < H + 20) {
      fore.fillStyle = "#ff5d8f";
      fore.beginPath();
      fore.moveTo(rx + 4, youY);
      fore.lineTo(rx + 12, youY - 5);
      fore.lineTo(rx + 12, youY + 5);
      fore.closePath();
      fore.fill();
      fore.strokeStyle = "rgba(255,93,143,.85)";
      fore.beginPath();
      fore.moveTo(rx - 20, youY);
      fore.lineTo(rx + 4, youY);
      fore.stroke();
      fore.font = `12px ${font}`;
      fore.fillText("YOU", rx - 24, youY + 4);
    }
  }

  function moveMascot(time: number, dt: number) {
    if (perchEl && !perchEl.isConnected) unperch();
    let goal: { x: number; y: number; rot: number };
    if (orbit) {
      goal = {
        x: orbit.x + 44 * Math.cos(1.5 * time) * (1 + 3.5 * swarmSpread),
        y: screenY(orbit.d) + 24 * Math.sin(1.5 * time) * (1 + 3.5 * swarmSpread),
        rot: 18 * Math.sin(1.5 * time),
      };
    } else if (perchEl) {
      const r = perchEl.getBoundingClientRect();
      const hr = host.getBoundingClientRect();
      goal = { x: r.left - hr.left + r.width / 2, y: r.top - hr.top + r.height / 2, rot: 0 };
      mascot.classList.add("perched");
    } else {
      goal =
        mode === "intro"
          ? { x: 0.72 * W, y: screenY(0) + 105, rot: 0 }
          : mode === "plunge"
            ? { x: Math.min(centerX() + 95, W - 44), y: screenY(chipDepth) - 14, rot: 24 }
            : mode === "landed"
              ? { x: 0.16 * W, y: 0.28 * H, rot: -8 }
              : mode === "round"
                ? { x: 48, y: H - 168, rot: 0 }
                : mode === "finale"
                  ? { x: 0.82 * W, y: 0.16 * H, rot: -6 }
                  : { x: 0.72 * W, y: 0.4 * H, rot: 6 };
    }
    const k = 1 - Math.exp((orbit ? -4.6 : perchEl ? -3.4 : -2.6) * dt);
    mascotX += (goal.x - mascotX) * k;
    mascotY += (goal.y - mascotY) * k;
    mascotRot += (goal.rot - mascotRot) * k;
    const bob = Math.sin(1.7 * time) * (perchEl ? 3 : 6);
    const half = mascot.offsetWidth / 2;
    mascot.style.transform = `translate3d(${mascotX - half}px,${mascotY - half + bob}px,0) rotate(${mascotRot + Math.sin(1.1 * time) * (perchEl ? 1.5 : 4)}deg)`;
    if (!reducedMotion && time - lastBubble > 2.2 + Math.random()) {
      lastBubble = time;
      bubble(mascotX + 20, mascotY + bob - 8, 1.5 + Math.random() * 2);
    }
    if (!reducedMotion && gold && time - lastGlint > 0.55 && sparks.length < 200) {
      lastGlint = time;
      sparks.push({ x: mascotX + rand(-10, 10), d: depthAt(mascotY + bob + rand(-4, 12)), vx: rand(-10, 10), vd: rand(-14, 6) / 2, r: 1.2 + Math.random() * 1.6, life: 0.6 + Math.random() * 0.5, t: 0, color: Math.random() < 0.5 ? "#ffd166" : "#ffe9a8" });
    }
  }

  // ---------- frame loop ----------
  let raf = 0;
  let last = performance.now();
  const t0 = last;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (destroyed || document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = (now - t0) / 1000;
    if (needsResize) resize();
    if (card && (mode === "round" || mode === "descend")) {
      const before = cardOffset();
      fitCard();
      const delta = cardOffset() - before;
      if (delta) {
        smooth += delta;
        cam += delta;
        camPrev += delta;
        if (mode === "round") target += delta;
      }
    }
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const p = (now - tw.t0) / tw.dur;
      if (p >= 1) {
        tw.upd(tw.ease(1));
        tweens.splice(i, 1);
        tw.done?.();
      } else tw.upd(tw.ease(Math.max(0, p)));
    }
    smooth += (target - smooth) * (1 - Math.exp(-6 * dt));
    camPrev = cam;
    cam = smooth + (reducedMotion ? 0 : 2.2 * Math.sin(0.45 * time));
    world.style.transform = `translate3d(0,${H / 2 - 2 * cam}px,0)`;
    const label = `${Math.round(shownDepth).toLocaleString()}m`;
    if (depthNum.textContent !== label) depthNum.textContent = label;
    vignette.style.opacity = Math.min(0.72, 0.25 + Math.max(0, cam) / 2400).toFixed(3);
    drawSea(time, dt);
    drawFore(time, dt);
    moveMascot(time, dt);
  }

  resize();
  dressMascot();
  jumpTo(-45);
  syncHud();
  raf = requestAnimationFrame(frame);

  function landEffects(p: Plunge, depth: number, onDone: () => void) {
    mode = "landed";
    const tier = p.tier!;
    audio.play(tier === "krillion" ? "krillion" : tier === "plankton" || tier === "tooclever" ? "land_small" : "land_big");
    const banner = makeLanded(p, depth);
    landedDepth = depth;
    round++;
    target = depth + 30;
    const x = centerX();
    const y = screenY(depth);
    const col = TIERS[tier].hex;
    switch (tier) {
      case "plankton":
        burst(x, y, "#8fa3c4", 8, 0.4);
        shownDepth = depth;
        countScore(p.newScore, false);
        break;
      case "tooclever":
        flash("rgba(255,159,67,.6)", 2, 130);
        shake();
        burst(x, y, col, 18, 0.7);
        shownDepth = depth;
        countScore(p.newScore, false);
        break;
      case "schooler":
        burst(x, y, col, 22, 0.8);
        shownDepth = depth;
        countScore(p.newScore, false);
        break;
      case "rare":
        inkCloud(x, y, 22);
        burst(x, y, col, 26, 0.9);
        shake();
        flash("rgba(255,82,82,.45)", 1, 240);
        shownDepth = depth;
        countScore(p.newScore, false);
        break;
      case "deepcut":
        spotlight(x, y, 200);
        burst(x, y, col, 18, 0.7);
        shownDepth = depth;
        countScore(p.newScore, false);
        later(() => dim.classList.remove("on"), 2300);
        break;
      case "krillion":
        swarmMode = "hold";
        swarmAt = { x, d: depth };
        banner.classList.add("perched");
        flash("rgba(255,209,102,.35)", 1, 220);
        pose("celebrate", 1250);
        orbit = { x, d: depth };
        later(() => {
          setGold(true, false);
          tween(1500, easeOutCubic, (v) => (swarmSpread = v), () => {
            swarm = null;
            swarmMode = null;
            swarmSpread = 0;
          });
          countScore(p.newScore, true);
          later(() => {
            const from = shownDepth;
            let step = 0;
            const iv = setInterval(() => {
              step++;
              shownDepth = Math.round(from + (depth - from) * (1 - Math.pow(1 - step / 8, 2)));
              depthNum.classList.remove("crank");
              void depthNum.offsetWidth;
              depthNum.classList.add("crank");
              if (step >= 8) {
                clearInterval(iv);
                shownDepth = depth;
              }
            }, 110);
            timers.push(iv as unknown as ReturnType<typeof setTimeout>);
          }, 350);
          later(() => {
            orbit = null;
            if (mode === "landed") perchEl = banner.querySelector(".icon");
          }, 900);
        }, 1000);
        break;
    }
    syncHud();
    clearTierLines();
    world.classList.remove("ds-reveal");
    onDone();
  }

  return {
    intro() {
      world.querySelectorAll(".ds-landed,.ds-card,.ds-tierline,.ds-chip").forEach((e) => e.remove());
      tierLines = null;
      card = null;
      world.classList.remove("ds-reveal");
      dim.classList.remove("on");
      tweens.length = 0;
      swarm = null;
      swarmMode = null;
      swarmSpread = 0;
      swarmAt = null;
      orbit = null;
      unperch();
      setGold(false);
      landedDepth = 0;
      round = 0;
      shownDepth = 0;
      score = 0;
      scoreNum.textContent = "0";
      mode = "intro";
      target = -45;
      syncHud();
    },

    /** Swim back up to the surface for the results screen. */
    finale() {
      world.querySelectorAll(".ds-landed,.ds-card,.ds-tierline,.ds-chip").forEach((e) => e.remove());
      tierLines = null;
      card = null;
      world.classList.remove("ds-reveal");
      dim.classList.remove("on");
      swarm = null;
      swarmMode = null;
      swarmSpread = 0;
      swarmAt = null;
      orbit = null;
      unperch();
      mode = "finale";
      tweens.length = 0;
      const from = target;
      tween(Math.min(9000, Math.max(2500, 3 * from)), easeOutCubic, (v) => (target = lerp(from, -45, v)));
      audio.play("surface");
      syncHud();
    },

    descendToRound(r: number, text: string, ms = 2200) {
      clearTierLines();
      world.classList.remove("ds-reveal");
      unperch();
      orbit = null;
      world.querySelectorAll<HTMLElement>(".ds-landed").forEach((e) => {
        e.style.transition = "opacity .6s";
        e.style.opacity = "0";
        setTimeout(() => e.remove(), 650);
      });
      roundDepth = landedDepth;
      makeCard(r, text, roundDepth, 0.45);
      mode = "descend";
      zap();
      syncHud();
      const from = target;
      tween(ms, easeInOutCubic, (v) => (target = lerp(from, roundDepth + cardOffset(), v)), () => {
        mode = "round";
        syncHud();
      });
    },

    /** Jump straight into a round, e.g. after a reload. */
    restore(r: number, text: string, done: Restored[]) {
      world.querySelectorAll(".ds-landed,.ds-card,.ds-tierline").forEach((e) => e.remove());
      tierLines = null;
      card = null;
      round = done.length;
      unperch();
      setGold(done.some((d) => d.tier === "krillion"));
      const total = done.reduce((s, d) => s + d.points, 0);
      shownDepth = landedDepth = total * 10;
      score = total;
      scoreNum.textContent = String(total);
      roundDepth = landedDepth;
      if (r < 7 && text) makeCard(r, text, roundDepth);
      jumpTo(roundDepth + cardOffset());
      mode = "round";
      syncHud();
    },

    plunge(p: Plunge, onDone: () => void) {
      const start = roundDepth;
      if (p.tier) {
        clearTierLines(true);
        tierLines = [];
        for (const id of TIER_IDS) {
          const d = start + TIERS[id].score * 10;
          const el = document.createElement("div");
          el.className = "ds-tierline";
          el.style.top = `${2 * d}px`;
          el.style.setProperty("--tc", `var(--tier-${id})`);
          el.innerHTML = `<div class="tag"><img src="${sprite(id)}" alt="">${TIERS[id].name.toUpperCase()} · ${TIERS[id].score}</div>`;
          el.style.opacity = "0";
          world.appendChild(el);
          const delay = 90 * tierLines.length;
          requestAnimationFrame(() => {
            el.style.transition = `opacity .55s ease-out ${delay}ms`;
            el.style.opacity = "1";
          });
          tierLines.push({ d, el, tier: id, passed: false });
        }
      }
      mode = "plunge";
      world.classList.add("ds-reveal");
      fallingTier = p.tier ?? "miss";
      if (card) {
        const c = card;
        burst(centerX(), screenY(start + 60), "#4de3ff", 12, 0.6);
        c.classList.add("gone");
        setTimeout(() => c.remove(), 650);
        card = null;
      }

      if (!p.tier) {
        const d = start + 40;
        shake();
        zap();
        audio.play("miss");
        flash("rgba(61,79,110,.5)", 1, 200);
        pose("sad", 2600);
        later(() => {
          makeLanded(p, d);
          landedDepth = start;
          round++;
          target = d + 30;
          shownDepth = start;
          countScore(p.newScore, false);
          mode = "landed";
          syncHud();
          later(() => world.classList.remove("ds-reveal"), 900);
          onDone();
        }, 900);
        return;
      }

      const tier = p.tier;
      const fall = FALL[tier];
      const end = start + TIERS[tier].score * 10;
      const chip = document.createElement("div");
      chip.className = "ds-chip ds-px";
      chip.style.setProperty("--cc", `var(--tier-${tier})`);
      chip.textContent = `“${p.answerText.toUpperCase()}”`;
      world.appendChild(chip);
      const from = start + 90;
      const depthFrom = shownDepth;
      chipDepth = from;
      chipFalling = true;
      audio.play("sink");

      switch (tier) {
        case "plankton":
          pose("sad", fall.dur + 800);
          break;
        case "tooclever": {
          flash("rgba(255,159,67,.7)", 3, 130);
          shake();
          pose("faint", 2400);
          const count = W < 700 ? 8 : 11;
          for (let i = 0; i < count; i++) {
            const fish = document.createElement("img");
            fish.src = sprite("schooler");
            fish.alt = "";
            fish.className = "ds-swarm-fish";
            stage.appendChild(fish);
            const ltr = i % 2 === 0;
            const x0 = ltr ? -70 : W + 70;
            const x1 = ltr ? W + 70 : -70;
            const y = 0.42 * H + rand(-130, 130);
            const delay = 110 * i;
            const dur = rand(1300, 2000);
            fish.animate(
              [
                { transform: `translate(${x0}px,${y}px) scaleX(${ltr ? 1 : -1})` },
                { transform: `translate(${(x0 + x1) / 2}px,${0.42 * H + rand(-30, 30)}px) scaleX(${ltr ? 1 : -1}) rotate(${rand(-14, 14)}deg)`, offset: 0.5 },
                { transform: `translate(${x1}px,${y + rand(-60, 60)}px) scaleX(${ltr ? 1 : -1})` },
              ],
              { duration: dur, delay, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "both" },
            );
            setTimeout(() => fish.remove(), Math.min(delay + dur + 100, fall.dur + 1400));
          }
          break;
        }
        case "rare":
          flash("rgba(255,82,82,.4)", 1, 220);
          inkCloud(centerX(), screenY(from), 10);
          break;
        case "deepcut":
          spotlight(centerX(), screenY(from));
          dim.classList.add("on");
          break;
        case "krillion": {
          flash("rgba(255,209,102,.45)", 1, 180);
          chip.classList.add("gold");
          swarmMode = "follow";
          swarmSpread = 0;
          swarm = [];
          const n = W < 700 ? 14 : 20;
          for (let i = 0; i < n; i++)
            swarm.push({ ang: Math.random() * Math.PI * 2, rad: 30 + Math.random() * 48, w: (0.7 + Math.random() * 1.5) * (Math.random() < 0.5 ? -1 : 1), ph: Math.random() * 9, s: 15 + Math.random() * 13 });
          break;
        }
      }

      tween(
        fall.dur,
        fall.ease,
        (v) => {
          chipDepth = lerp(from, end, v);
          let rot: number;
          if (tier === "plankton") {
            chipWobble = 36 * Math.sin(7 * v) * (1 - 0.25 * v);
            rot = 0.55 * chipWobble;
          } else if (tier === "tooclever") {
            chipWobble = 7 * Math.sin(42 * v) + rand(-2, 2);
            rot = rand(-3, 3);
          } else if (tier === "krillion") {
            chipWobble = Math.sin(24 * v) * (1 - v) * 26;
            rot = 0.5 * chipWobble;
          } else {
            chipWobble = Math.sin(16 * v) * (1 - v) * 14;
            rot = 0.4 * chipWobble;
          }
          chip.style.transform = `translate3d(calc(-50% + ${chipWobble}px),${2 * chipDepth}px,0) rotate(${rot}deg)`;
          target = chipDepth + 30;
          if (tier !== "krillion") shownDepth = lerp(depthFrom, end, v);
          const x = centerX() + chipWobble;
          const y = screenY(chipDepth);
          if (tier === "plankton") {
            if (Math.random() < 0.25) slowBubble(x + rand(-30, 30), y);
          } else if (tier === "rare") {
            if (Math.random() < 0.09) inkCloud(x + rand(-20, 20), y - 10, 3);
          } else if (tier === "krillion") {
            if (Math.random() < 0.5) bubble(x + rand(-30, 30), y, 1.5 + Math.random() * 2);
          } else if (tier === "deepcut") {
            spotlight(x, y);
            if (Math.random() < 0.3) bubble(x + rand(-20, 20), y, 1 + Math.random() * 2);
          } else if (Math.random() < 0.6) {
            bubble(x + rand(-34, 34), y + rand(-8, 4), 1.5 + Math.random() * 2.5);
          }
          if (tierLines)
            for (const t of tierLines)
              if (!t.passed && chipDepth > t.d - 4) {
                t.passed = true;
                t.el.classList.add("passed");
                audio.play("tierline");
                if (t.tier !== tier) burst(centerX(), screenY(t.d), TIERS[t.tier].hex, 7, 0.5);
              }
        },
        () => {
          chipFalling = false;
          chip.remove();
          landEffects(p, end, onDone);
        },
      );
    },

    /** Show an already-scored round without animating (after a reload). */
    showLanded(p: Plunge, onDone?: () => void) {
      const d = p.tier ? roundDepth + p.points * 10 : roundDepth + 40;
      card?.remove();
      card = null;
      const el = makeLanded(p, d);
      if (p.tier === "krillion") {
        setGold(true);
        el.classList.add("perched");
        perchEl = el.querySelector(".icon");
      } else unperch();
      landedDepth = p.tier ? d : roundDepth;
      round++;
      shownDepth = landedDepth;
      score = p.newScore;
      scoreNum.textContent = String(p.newScore);
      jumpTo(d + 30);
      mode = "landed";
      syncHud();
      if (onDone) requestAnimationFrame(onDone);
    },

    /** 0 → 1 as the round clock runs out. */
    setUrgency(u: number) {
      host.style.setProperty("--ds-urgency", u.toFixed(3));
      edge.classList.toggle("danger", u > 0.8);
      if (u > 0.8 && u < 1) {
        const s = Math.ceil((1 - u) * 15);
        if (s !== lastTick) {
          lastTick = s;
          audio.play("tick");
        }
      } else lastTick = -1;
    },

    typeFx(x: number, y: number) {
      bubble(x + rand(-3, 3), y + rand(4, 12), 1 + Math.random() * 2);
      if (Math.random() < 0.3) bubble(x + rand(-8, 8), y + rand(2, 10), 1 + Math.random() * 1.6);
    },

    submitFx(rect: DOMRect) {
      zap();
      audio.play("submit");
      const hr = host.getBoundingClientRect();
      for (let i = 0; i < 12; i++) bubble(rect.left - hr.left + rand(0, rect.width), rect.top - hr.top + rand(0, rect.height), 2 + Math.random() * 3);
      edge.classList.remove("danger");
      host.style.setProperty("--ds-urgency", "0");
    },

    rejectFx() {
      zap();
      audio.play("reject");
      slowBubble(centerX() + rand(-40, 40), H - 120);
      slowBubble(centerX() + rand(-40, 40), H - 130);
    },

    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      removeEventListener("resize", onResize);
      ro.disconnect();
      host.removeEventListener("pointermove", onPointer);
      mascot.removeEventListener("click", onPoke);
      muteBtn.removeEventListener("click", onMute);
      unsubMute();
      unsubPrefs();
      timers.forEach((t) => {
        clearTimeout(t);
        clearInterval(t);
      });
      if (poseTimer) clearTimeout(poseTimer);
      tweens.length = 0;
      host.innerHTML = "";
    },
  };
}
