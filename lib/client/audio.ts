// Synthesised sound effects (Web Audio, no files).

export type SfxEvent =
  | "submit"
  | "reject"
  | "tierline"
  | "sink"
  | "land_small"
  | "land_big"
  | "krillion"
  | "miss"
  | "tick"
  | "surface"
  | "blub"
  | "descend"
  | "begin";

const MUTE_KEY = "krillion-muted";

type ToneOpts = {
  type?: OscillatorType;
  f0: number;
  f1?: number;
  dur?: number;
  a?: number;
  peak?: number;
  lp?: number;
  delay?: number;
};
type NoiseOpts = { dur?: number; lp?: number; hp?: number; peak?: number; a?: number; delay?: number; sweepTo?: number };

class Sfx {
  private ac: AudioContext | null = null;
  private out: GainNode | null = null;
  private muted = false;
  private listeners = new Set<() => void>();
  private armed = false;

  constructor() {
    if (typeof window === "undefined") return;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {}
  }

  /** Browsers only allow audio after a gesture, so unlock on the first one. */
  arm() {
    if (this.armed || typeof document === "undefined") return;
    this.armed = true;
    const unlock = () => this.unlock();
    for (const ev of ["pointerdown", "keydown"]) document.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  private unlock() {
    if (!this.ac) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ac = new Ctx();
      this.out = this.ac.createGain();
      this.out.gain.value = this.muted ? 0 : 0.75;
      this.out.connect(this.ac.destination);
    }
    if (this.ac.state !== "running") this.ac.resume().catch(() => {});
  }

  isMuted() {
    return this.muted;
  }

  toggleMuted() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch {}
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.75;
    if (!this.muted) this.unlock();
    this.listeners.forEach((l) => l());
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private env(g: GainNode, t: number, a: number, peak: number, dur: number) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(1e-4, t + a + dur);
  }

  private tone({ type = "sine", f0, f1, dur = 0.2, a = 0.005, peak = 0.3, lp, delay = 0 }: ToneOpts) {
    const ac = this.ac!;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = ac.createGain();
    this.env(g, t, a, peak, dur);
    let node: AudioNode = osc;
    if (lp) {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.out!);
    osc.start(t);
    osc.stop(t + dur + a + 0.05);
  }

  private noise({ dur = 0.3, lp = 1200, hp, peak = 0.25, a = 0.003, delay = 0, sweepTo }: NoiseOpts) {
    const ac = this.ac!;
    const t = ac.currentTime + delay;
    const len = Math.ceil(ac.sampleRate * (dur + 0.1));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const low = ac.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.setValueAtTime(lp, t);
    if (sweepTo) low.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    src.connect(low);
    let node: AudioNode = low;
    if (hp) {
      const high = ac.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = hp;
      low.connect(high);
      node = high;
    }
    const g = ac.createGain();
    this.env(g, t, a, peak, dur);
    node.connect(g);
    g.connect(this.out!);
    src.start(t);
    src.stop(t + dur + 0.1);
  }

  private arp(freqs: number[], { type = "triangle" as OscillatorType, step = 0.12, dur = 0.5, peak = 0.16, lp = undefined as number | undefined } = {}) {
    freqs.forEach((f0, i) => this.tone({ type, f0, dur, peak, lp, delay: i * step }));
  }

  play(e: SfxEvent) {
    if (this.muted || !this.ac || !this.out || document.hidden) return;
    if (this.ac.state !== "running") {
      this.ac.resume().catch(() => {});
      return;
    }
    switch (e) {
      case "submit":
        this.tone({ f0: 1150, dur: 0.16, a: 0.003, peak: 0.16 });
        break;
      case "reject":
        this.noise({ dur: 0.22, lp: 420, peak: 0.2 });
        this.tone({ f0: 150, f1: 62, dur: 0.36, peak: 0.22, lp: 700 });
        break;
      case "tierline":
        this.tone({ type: "triangle", f0: 780, f1: 1560, dur: 0.07, peak: 0.13, lp: 2500 });
        break;
      case "sink":
        this.tone({ f0: 1150, dur: 0.7, a: 0.01, peak: 0.1 });
        this.noise({ dur: 1.3, lp: 1400, sweepTo: 180, peak: 0.16 });
        this.tone({ f0: 300, f1: 60, dur: 1.3, peak: 0.1 });
        break;
      case "land_small":
        this.tone({ f0: 140, f1: 70, dur: 0.25, peak: 0.28, lp: 600 });
        this.noise({ dur: 0.14, lp: 500, peak: 0.1 });
        break;
      case "land_big":
        this.tone({ f0: 80, f1: 45, dur: 0.6, peak: 0.38 });
        this.noise({ dur: 0.7, lp: 900, sweepTo: 200, peak: 0.18, delay: 0.02 });
        this.tone({ type: "triangle", f0: 523, dur: 0.4, peak: 0.09, delay: 0.15 });
        break;
      case "krillion":
        this.tone({ f0: 60, f1: 40, dur: 1.2, peak: 0.34 });
        this.arp([784, 988, 1175, 1568], { step: 0.13, dur: 0.7, peak: 0.15, lp: 3000 });
        this.noise({ dur: 1.4, lp: 2500, hp: 1200, peak: 0.05, delay: 0.3 });
        break;
      case "miss":
        this.tone({ f0: 220, f1: 52, dur: 0.7, peak: 0.24 });
        this.noise({ dur: 0.5, lp: 400, peak: 0.14, delay: 0.05 });
        break;
      case "tick":
        this.tone({ f0: 880, dur: 0.07, peak: 0.16 });
        this.tone({ f0: 880, dur: 0.05, peak: 0.06, delay: 0.12 });
        break;
      case "surface":
        this.noise({ dur: 1.6, lp: 300, sweepTo: 3000, peak: 0.16 });
        this.tone({ f0: 80, f1: 600, dur: 1.5, peak: 0.08 });
        break;
      case "blub": {
        const k = 0.85 + Math.random() * 0.45;
        this.tone({ f0: 260 * k, f1: 720 * k, dur: 0.13, peak: 0.22, lp: 2200 });
        this.noise({ dur: 0.05, lp: 1800, hp: 700, peak: 0.05 });
        break;
      }
      case "descend":
      case "begin":
        this.noise({ dur: 1.1, lp: 2000, sweepTo: 240, peak: 0.15 });
        this.tone({ f0: 110, f1: 48, dur: 1.2, peak: 0.32 });
        this.tone({ type: "triangle", f0: 784, dur: 0.5, peak: 0.12, lp: 3000 });
        this.tone({ type: "triangle", f0: 523, dur: 0.75, peak: 0.12, lp: 3000, delay: 0.22 });
        break;
    }
  }
}

let instance: Sfx | null = null;
export function sfx(): Sfx {
  return (instance ??= new Sfx());
}
