// HMAC-signed tokens (Web Crypto, so it runs on Cloudflare).

const enc = new TextEncoder();
const keys = new Map<string, Promise<CryptoKey>>();

function key(secret: string) {
  let k = keys.get(secret);
  if (!k) {
    k = crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    keys.set(secret, k);
  }
  return k;
}

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Compact signed token: base64url(json).signature */
export async function sign(payload: object, secret: string): Promise<string> {
  const body = toB64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body));
  return `${body}.${toB64url(new Uint8Array(sig))}`;
}

export async function verify<T>(token: unknown, secret: string): Promise<T | null> {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key(secret), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    return JSON.parse(new TextDecoder().decode(fromB64url(body))) as T;
  } catch {
    return null;
  }
}

export type Receipt = {
  v: 1;
  scope: "daily" | "archive" | "unlimited" | "pack" | "room";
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
  scope: "daily" | "archive" | "unlimited" | "pack" | "room";
  game: string;
  playerId: string;
};
