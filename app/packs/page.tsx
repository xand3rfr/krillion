"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadHistory } from "@/lib/client/storage";
import { packGameKey, type PackInfo } from "@/lib/game/packs";
import SiteMenu from "../components/SiteMenu";
import PackArt from "../components/PackArt";

type Pack = PackInfo & { dives: number };

export default function Packs() {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const [error, setError] = useState(false);
  const [scores, setScores] = useState<Record<string, number>>({});

  useEffect(() => {
    fetch("/api/packs")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list: Pack[]) => {
        const h = loadHistory().pack;
        setScores(Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v.score])));
        setPacks(list);
      })
      .catch(() => setError(true));
  }, []);

  return (
    <main className="page">
      <SiteMenu />
      <div className="page-inner">
        <p className="ds-done-krill">KRILLION</p>
        <p className="page-kicker">THEMED PACKS · DIVES WITH A THEME</p>
        {error && <p className="page-sub">The packs are lost at sea. Try again in a moment.</p>}
        {!packs && !error && <p className="ds-boot-label">surfacing the packs…</p>}
        {packs?.map((p) => {
          const played = Array.from({ length: p.dives }, (_, i) => scores[packGameKey(p.id, i + 1)]);
          const next = played.findIndex((s) => s === undefined) + 1 || 1;
          const done = played.filter((s) => s !== undefined).length;
          return (
            <section key={p.id} className="pack-card">
              <div className="pack-hero">
                <PackArt pack={p.id} />
                <span className="pack-badge">KICK-OFF</span>
              </div>
              <div className="pack-body">
              <h2>{p.title.toUpperCase()}</h2>
              <p className="pack-meta">
                {p.dives} games · {p.blurb.toLowerCase()}
              </p>
              <p className="pack-progress">
                {done} of {p.dives} games played
              </p>
              <ul className="pack-dives">
                {played.map((s, i) => (
                  <li key={i}>
                    <Link href={`/packs/play?pack=${p.id}&dive=${i + 1}`} prefetch={false} className={s === undefined ? "pack-dive" : "pack-dive done"}>
                      <span>#{i + 1}</span>
                      <b>{s === undefined ? "▼" : s}</b>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/packs/play?pack=${p.id}&dive=${next}`} prefetch={false} className="pack-cta">
                {done === p.dives ? "ALL GAMES PLAYED · SEE RESULTS →" : `TAKE THE FIELD · GAME #${next} →`}
              </Link>
              </div>
            </section>
          );
        })}
        <p className="pack-more">MORE PACKS ARE BEING CHARTED…</p>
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
