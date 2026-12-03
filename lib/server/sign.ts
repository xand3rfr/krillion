import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const s =
    process.env.KRILLION_SECRET ??
    (process.env.NODE_ENV === "production" ? undefined : "dev-only-krillion-secret");
  if (!s) throw new Error("Set KRILLION_SECRET to sign receipts in production.");
  return s;
}

function b64(buf: Buffer | string) {
  return Buffer.from(buf).toString("base64url");
}

function mac(body: string) {
  return createHmac("sha256", secret()).update(body).digest("base64url");
}

/** Compact signed token: base64url(json).signature */
export function sign(payload: object): string {
  const body = b64(JSON.stringify(payload));
  return `${body}.${mac(body)}`;
}

export function verify<T>(token: unknown): T | null {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export type Receipt = {
  v: 1;
  scope: "daily" | "archive" | "unlimited";
  game: string;
  round: string;
  playerId: string;
  runId: string;
  answer: string | null;
  score: number;
  issuedAt: number;
};

export type SetToken = { v: 1; kind: "unlimited"; ids: string[]; issuedAt: number };

export type RevealToken = {
  v: 1;
  kind: "reveal";
  scope: "daily" | "archive" | "unlimited";
  game: string;
  playerId: string;
};
