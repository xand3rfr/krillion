"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { loadHistory } from "@/lib/client/storage";
import { dateForDayNumber, dayNumberFor, etDateString } from "@/lib/game/day";
import SiteMenu from "../components/SiteMenu";

type Row = { n: number; date: string; score?: number; daily?: boolean };

let cached: { key: string; rows: Row[] } | null = null;

function rows(): Row[] {
  const today = dayNumberFor(etDateString());
  const h = loadHistory();
  const key = `${today}:${JSON.stringify(Object.keys(h.daily))}:${JSON.stringify(Object.keys(h.archive))}`;
  if (cached?.key === key) return cached.rows;
  const out: Row[] = [];
  for (let n = today - 1; n >= 1; n--) {
    const date = dateForDayNumber(n);
    const d = h.daily[date];
    const a = h.archive[date];
    out.push({ n, date, score: d?.score ?? a?.score, daily: !!d });
  }
  cached = { key, rows: out };
  return out;
}

const noop = () => () => {};

export default function Archive() {
  const list = useSyncExternalStore(noop, rows, () => null);
  return (
    <main className="page">
      <SiteMenu />
      <div className="page-inner">
        <p className="ds-done-krill">KRILLION</p>
        <p className="page-kicker">THE ARCHIVE · EVERY DIVE THAT&apos;S AIRED</p>
        <p className="page-sub archive-sub">Replay any past daily. Archive dives don&apos;t touch your streak.</p>
        {list === null ? (
          <p className="ds-boot-label">surfacing the logbook…</p>
        ) : list.length === 0 ? (
          <p className="page-sub">Nothing archived yet — today is dive #1.</p>
        ) : (
          <ul className="archive-list">
            {list.map((r) => (
              <li key={r.n}>
                <Link href={`/archive/play?day=${r.n}`} prefetch={false} className="archive-row">
                  <span className="archive-n">#{r.n}</span>
                  <span className="archive-date">{r.date}</span>
                  <span className="archive-score">{r.score === undefined ? "dive ▼" : `${r.score}${r.daily ? "" : " ⟲"}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="page-links">
          <Link href="/" className="btn-quiet">
            DAILY DIVE
          </Link>{" "}
          <Link href="/unlimited/classic" className="btn-quiet">
            UNLIMITED ∞
          </Link>
        </p>
      </div>
    </main>
  );
}
