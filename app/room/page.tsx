"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { getPlayerId } from "@/lib/client/storage";
import { TIERS, TIER_IDS, ROUNDS_PER_DAY, type TierId } from "@/lib/game/tiers";
import type { DiveSet, RoundResult } from "@/lib/game/types";
import DiveGame from "../components/DiveGame";
import SiteMenu from "../components/SiteMenu";

type Player = { id: string; name: string; rounds: number[] };
type Room = {
  code: string;
  host: string;
  started: number;
  players: Player[];
  token?: string;
  prompts?: { id: string; text: string }[];
};

const NAME_KEY = "krillion:name:v1";
const TIER_BY_SCORE = new Map<number, TierId>(TIER_IDS.map((t) => [TIERS[t].score, t]));
const total = (p: Player) => p.rounds.reduce((a, b) => a + b, 0);

async function post(body: Record<string, unknown>) {
  const r = await fetch("/api/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId: getPlayerId(), ...body }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Something went wrong.");
  return d;
}

function Squares({ rounds }: { rounds: number[] }) {
  return (
    <span className="rival-squares">
      {Array.from({ length: ROUNDS_PER_DAY }, (_, i) => {
        const s = rounds[i];
        const tier = s === undefined ? null : (TIER_BY_SCORE.get(s) ?? "miss");
        return <i key={i} style={{ background: tier === null ? undefined : tier === "miss" ? "var(--tier-miss)" : TIERS[tier].color }} />;
      })}
    </span>
  );
}

/** Live progress of everyone else in the room: round, landed tiers and score. Never answers. */
function Rivals({ room, me, done }: { room: Room; me: string; done: boolean }) {
  const ranked = [...room.players].sort((a, b) => total(b) - total(a));
  const allDone = room.players.every((p) => p.rounds.length >= ROUNDS_PER_DAY);
  if (done) {
    const top = total(ranked[0]);
    const winners = ranked.filter((p) => total(p) === top);
    return (
      <div className="room-board ds-px">
        <p className="room-board-title">
          {allDone
            ? winners.length > 1
              ? `TIE AT ${top} · ${winners.map((w) => w.name).join(" & ")}`
              : `${winners[0].id === me ? "YOU WIN" : `${winners[0].name.toUpperCase()} WINS`} · ${top}`
            : "WAITING FOR THE OTHERS…"}
        </p>
        <ol>
          {ranked.map((p, i) => (
            <li key={p.id} className={p.id === me ? "me" : undefined}>
              <span className="room-rank">{i + 1}</span>
              <span className="room-name">{p.id === me ? `${p.name} (you)` : p.name}</span>
              <Squares rounds={p.rounds} />
              <b>{total(p)}</b>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div className="rivals">
      {room.players
        .filter((p) => p.id !== me)
        .map((p) => (
          <div key={p.id} className="rival ds-px">
            <span className="rival-name">{p.name}</span>
            <Squares rounds={p.rounds} />
            <span className="rival-score">
              {p.rounds.length >= ROUNDS_PER_DAY ? "✓ " : `R${Math.min(p.rounds.length + 1, 7)} · `}
              {total(p)}
            </span>
          </div>
        ))}
    </div>
  );
}

function RoomScreen() {
  const params = useSearchParams();
  const [code, setCode] = useState<string | null>(params.get("code")?.toUpperCase() ?? null);
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState(() => (typeof window === "undefined" ? "" : (localStorage.getItem(NAME_KEY) ?? "")));
  const [entry, setEntry] = useState(params.get("code")?.toUpperCase() ?? "");
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const me = typeof window === "undefined" ? "" : getPlayerId();

  // poll the room every 2 s
  useEffect(() => {
    if (!code || !joined) return;
    let live = true;
    const load = () =>
      fetch(`/api/room?code=${code}`)
        .then(async (r) => {
          const d = await r.json();
          if (!live) return;
          if (!r.ok) setError(d.error ?? "Lost the room.");
          else setRoom(d);
        })
        .catch(() => {});
    load();
    const iv = setInterval(load, 2000);
    return () => {
      live = false;
      clearInterval(iv);
    };
  }, [code, joined]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };
  const saveName = () => localStorage.setItem(NAME_KEY, name.trim());

  const roomSet = useMemo<DiveSet | null>(() => {
    if (!room?.started || !room.token || !room.prompts) return null;
    return {
      mode: "room",
      date: `room:${room.code}`,
      dayNumber: 1,
      resetsAt: new Date(room.started + 86_400_000).toISOString(),
      prompts: room.prompts,
      token: room.token,
    };
    // the set is fixed once the room starts; ignore later polls
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.started, room?.token]);

  const onResults = useCallback(
    (results: RoundResult[]) => {
      if (!code) return;
      if (results.length >= ROUNDS_PER_DAY) setDone(true);
      post({ action: "progress", code, round: results.length, receipts: results.map((r) => r.receipt).filter(Boolean) }).catch(() => {});
    },
    [code],
  );

  if (roomSet && room) {
    return <DiveGame mode="room" roomSet={roomSet} overlay={<Rivals room={room} me={me} done={done} />} onResults={onResults} />;
  }

  const link = code && typeof window !== "undefined" ? `${location.origin}/room?code=${code}` : "";

  return (
    <main className="page">
      <SiteMenu />
      <div className="page-inner">
        <p className="ds-done-krill">KRILLION</p>
        <p className="page-kicker">DIVE TOGETHER · SAME PROMPTS, BEST SCORE WINS</p>
        {error && <p className="room-error">{error}</p>}

        {!joined ? (
          <section className="room-card ds-px">
            <label className="room-label">
              YOUR NAME
              <input className="room-input" maxLength={16} value={name} placeholder="Diver" onChange={(e) => setName(e.target.value)} />
            </label>
            <button
              className="keep-diving"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  saveName();
                  const d = await post({ action: "create", name });
                  setCode(d.code);
                  setJoined(true);
                  history.replaceState(null, "", `/room?code=${d.code}`);
                })
              }
            >
              CREATE A ROOM
            </button>
            <p className="fathom">
              <span>or join one</span>
            </p>
            <div className="room-join">
              <input className="room-input code" maxLength={4} value={entry} placeholder="CODE" onChange={(e) => setEntry(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
              <button
                className="btn-quiet"
                disabled={busy || entry.length !== 4}
                onClick={() =>
                  act(async () => {
                    saveName();
                    await post({ action: "join", code: entry, name });
                    setCode(entry);
                    setJoined(true);
                    history.replaceState(null, "", `/room?code=${entry}`);
                  })
                }
              >
                JOIN →
              </button>
            </div>
          </section>
        ) : !room ? (
          <p className="ds-boot-label">opening the room…</p>
        ) : (
          <section className="room-card ds-px">
            <p className="room-code-label">ROOM CODE</p>
            <p className="room-code">{room.code}</p>
            <button
              className="btn-quiet"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {}
              }}
            >
              {copied ? "LINK COPIED ✓" : "COPY INVITE LINK"}
            </button>
            <p className="fathom">
              <span>divers · {room.players.length}/8</span>
            </p>
            <ul className="room-players">
              {room.players.map((p) => (
                <li key={p.id}>
                  {p.name}
                  {p.id === room.host && <span> · host</span>}
                  {p.id === me && <span> · you</span>}
                </li>
              ))}
            </ul>
            {room.host === me ? (
              <button className="keep-diving" disabled={busy || room.players.length < 2} onClick={() => act(() => post({ action: "start", code: room.code }))}>
                {room.players.length < 2 ? "WAITING FOR A RIVAL…" : "START THE DIVE ▼"}
              </button>
            ) : (
              <p className="ds-boot-label">waiting for the host to start…</p>
            )}
          </section>
        )}
        <p className="page-links">
          <Link href="/" className="btn-quiet">
            DAILY DIVE
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function RoomPage() {
  return (
    <Suspense>
      <RoomScreen />
    </Suspense>
  );
}
