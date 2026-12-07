// Multiplayer rooms, stored in Cloudflare D1 (binding name: DB).
import { ROUNDS_PER_DAY } from "../game/tiers";
import { dailyPromptIds, promptById, randomPromptIds } from "./bank";
import { dayNumberFor, etDateString } from "../game/day";
import { sign, verify, type Receipt } from "./sign";

type D1Result<T> = { results: T[] };
type D1Stmt = {
  bind(...v: unknown[]): D1Stmt;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<unknown>;
};
export type D1 = { prepare(sql: string): D1Stmt; exec(sql: string): Promise<unknown> };

export type RoomToken = { v: 1; kind: "room"; code: string; ids: string[] };

const MAX_PLAYERS = 8;
const ROOM_TTL = 24 * 3600 * 1000;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

let schemaReady = false;
async function schema(db: D1) {
  if (schemaReady) return;
  await db.exec(
    "CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, host TEXT NOT NULL, ids TEXT NOT NULL, started INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);" +
      "CREATE TABLE IF NOT EXISTS players (code TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, rounds TEXT NOT NULL DEFAULT '[]', joined INTEGER NOT NULL, PRIMARY KEY (code, id));",
  );
  schemaReady = true;
}

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const ID = /^[A-Za-z0-9_-]{8,128}$/;
const cleanName = (n: unknown) => (typeof n === "string" ? n.replace(/[^\p{L}\p{N} _.'-]/gu, "").trim().slice(0, 16) : "");

type RoomRow = { code: string; host: string; ids: string; started: number; created: number };
type PlayerRow = { id: string; name: string; rounds: string; joined: number };

async function room(db: D1, code: unknown) {
  if (typeof code !== "string" || !/^[A-Z]{4}$/.test(code)) return null;
  const r = await db.prepare("SELECT * FROM rooms WHERE code = ?").bind(code).first<RoomRow>();
  return r && Date.now() - r.created < ROOM_TTL ? r : null;
}

export async function roomPost(req: Request, secret: string, db: D1 | undefined) {
  if (!db) return json({ error: "Multiplayer needs a D1 database bound as DB." }, 501);
  await schema(db);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b.playerId !== "string" || !ID.test(b.playerId)) return json({ error: "bad request" }, 400);
  const me = b.playerId;

  if (b.action === "create") {
    const name = cleanName(b.name) || "Diver";
    const today = dailyPromptIds(dayNumberFor(etDateString()));
    const { ids } = randomPromptIds(ROUNDS_PER_DAY, "mixed", today, []);
    let code = "";
    for (let tries = 0; tries < 10; tries++) {
      code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
      if (!(await room(db, code))) break;
    }
    await db.prepare("DELETE FROM players WHERE code = ?").bind(code).run();
    await db.prepare("INSERT OR REPLACE INTO rooms (code, host, ids, started, created) VALUES (?, ?, ?, 0, ?)").bind(code, me, JSON.stringify(ids), Date.now()).run();
    await db.prepare("INSERT INTO players (code, id, name, joined) VALUES (?, ?, ?, ?)").bind(code, me, name, Date.now()).run();
    return json({ code });
  }

  const r = await room(db, b.code);
  if (!r) return json({ error: "That room doesn't exist or has closed." }, 404);

  if (b.action === "join") {
    const existing = await db.prepare("SELECT id FROM players WHERE code = ? AND id = ?").bind(r.code, me).first();
    if (!existing) {
      if (r.started) return json({ error: "That dive has already started." }, 409);
      const count = await db.prepare("SELECT COUNT(*) AS n FROM players WHERE code = ?").bind(r.code).first<{ n: number }>();
      if ((count?.n ?? 0) >= MAX_PLAYERS) return json({ error: "That room is full." }, 409);
      await db.prepare("INSERT INTO players (code, id, name, joined) VALUES (?, ?, ?, ?)").bind(r.code, me, cleanName(b.name) || "Diver", Date.now()).run();
    }
    return json({ code: r.code });
  }

  if (b.action === "start") {
    if (r.host !== me) return json({ error: "Only the host can start." }, 403);
    await db.prepare("UPDATE rooms SET started = ? WHERE code = ?").bind(Date.now(), r.code).run();
    return json({ ok: true });
  }

  if (b.action === "progress") {
    // Scores come only from signed round receipts, so nobody can fake them.
    const receipts = Array.isArray(b.receipts) ? b.receipts.slice(0, ROUNDS_PER_DAY * 4) : [];
    const played = Math.max(0, Math.min(ROUNDS_PER_DAY, Number(b.round) || 0));
    const rounds: number[] = new Array(played).fill(0);
    for (const t of receipts) {
      const rc = await verify<Receipt>(t, secret);
      if (!rc || rc.playerId !== me || rc.game !== `room:${r.code}`) continue;
      const i = Number(rc.round.slice(1)) - 1;
      if (i >= 0 && i < played) rounds[i] = Math.max(rounds[i], rc.score);
    }
    await db.prepare("UPDATE players SET rounds = ? WHERE code = ? AND id = ?").bind(JSON.stringify(rounds), r.code, me).run();
    return json({ ok: true });
  }
  return json({ error: "bad action" }, 400);
}

export async function roomGet(req: Request, secret: string, db: D1 | undefined) {
  if (!db) return json({ error: "Multiplayer needs a D1 database bound as DB." }, 501);
  await schema(db);
  const r = await room(db, new URL(req.url).searchParams.get("code"));
  if (!r) return json({ error: "That room doesn't exist or has closed." }, 404);
  const { results } = await db.prepare("SELECT id, name, rounds, joined FROM players WHERE code = ? ORDER BY joined").bind(r.code).all<PlayerRow>();
  const ids = JSON.parse(r.ids) as string[];
  const out: Record<string, unknown> = {
    code: r.code,
    host: r.host,
    started: r.started,
    players: results.map((p) => ({ id: p.id, name: p.name, rounds: JSON.parse(p.rounds) as number[] })),
  };
  if (r.started) {
    out.token = await sign({ v: 1, kind: "room", code: r.code, ids } satisfies RoomToken, secret);
    out.prompts = ids.map((id, i) => ({ id: `p${i + 1}`, text: promptById(id)?.text ?? "" }));
  }
  return json(out);
}
