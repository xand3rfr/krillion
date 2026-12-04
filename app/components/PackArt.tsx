"use client";

import { useEffect, useRef } from "react";

const PX = 4;

/** Night stadium under floodlights, drawn as chunky pixel art. */
function drawStadium(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#070d24");
  sky.addColorStop(0.55, "#0e2a3a");
  sky.addColorStop(1, "#0b3a2a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = "#cfe8ff";
  for (let i = 0; i < 40; i++) ctx.fillRect(Math.floor((rnd() * w) / PX) * PX, Math.floor((rnd() * h * 0.45) / PX) * PX, 2, 2);

  const towers = [0.12, 0.38, 0.62, 0.88];
  // light beams first, so the stands draw over them
  for (const t of towers) {
    const x = t * w;
    const top = h * 0.12;
    const beam = ctx.createLinearGradient(x, top, x, h * 0.8);
    beam.addColorStop(0, "rgba(200,255,220,0.42)");
    beam.addColorStop(1, "rgba(120,255,170,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - 6, top);
    ctx.lineTo(x + 6, top);
    ctx.lineTo(w * 0.5 + (x - w * 0.5) * 0.2 + 70, h * 0.8);
    ctx.lineTo(w * 0.5 + (x - w * 0.5) * 0.2 - 70, h * 0.8);
    ctx.closePath();
    ctx.fill();
  }

  // stands: a stepped bowl silhouette
  const standTop = h * 0.42;
  for (let x = 0; x < w; x += PX) {
    const edge = Math.abs(x / w - 0.5) * 2;
    const y = Math.round((standTop - edge * edge * h * 0.12) / PX) * PX;
    ctx.fillStyle = "#06101c";
    ctx.fillRect(x, y, PX, h);
    // crowd specks
    for (let cy = y + PX * 2; cy < h * 0.64; cy += PX * 2) {
      if (rnd() < 0.35) {
        ctx.fillStyle = ["#ff5d8f", "#4de3ff", "#ffd166", "#e8f1ff"][(rnd() * 4) | 0];
        ctx.fillRect(x, cy, 2, 2);
      }
    }
  }

  // towers with light heads
  for (const t of towers) {
    const x = Math.round((t * w) / PX) * PX;
    ctx.fillStyle = "#0a1628";
    ctx.fillRect(x - 2, h * 0.14, 4, h * 0.5);
    ctx.fillStyle = "#f4fff6";
    ctx.fillRect(x - 12, h * 0.1, 24, 8);
    ctx.fillStyle = "#9dffc3";
    ctx.fillRect(x - 12, h * 0.1 + 8, 24, 2);
  }

  // pitch
  const pitchTop = Math.round((h * 0.66) / PX) * PX;
  for (let y = pitchTop; y < h; y += PX * 3) {
    ctx.fillStyle = ((y - pitchTop) / (PX * 3)) % 2 === 0 ? "#1f7a3e" : "#24894a";
    ctx.fillRect(0, y, w, PX * 3);
  }
  ctx.fillStyle = "rgba(232,241,255,0.75)";
  ctx.fillRect(0, pitchTop + PX * 2, w, 2);
  ctx.fillRect(w / 2 - 1, pitchTop + PX * 2, 2, h);
  ctx.strokeStyle = "rgba(232,241,255,0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.86, 34, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  // a pixel ball
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(w * 0.64, h * 0.82, 8, 8);
  ctx.fillStyle = "#050a14";
  ctx.fillRect(w * 0.64 + 3, h * 0.82 + 3, 2, 2);
}

export default function PackArt({ pack }: { pack: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const w = c.clientWidth || 340;
    const h = c.clientHeight || 170;
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    if (pack === "sports") drawStadium(ctx, w, h);
  }, [pack]);
  return <canvas ref={ref} className="pack-art" aria-hidden="true" />;
}
