"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadHistory } from "@/lib/client/storage";
import { packGameKey, type PackInfo } from "@/lib/game/packs";
import SiteMenu from "../components/SiteMenu";
import TierIcon from "../components/TierIcon";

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
        <h1 className="page-title">Themed packs</h1>
        <p className="page-sub">Fixed sets of seven prompts on one theme. Replay any dive; packs don&apos;t touch your daily streak.</p>
        {error && <p className="page-sub">The packs are lost at sea. Try again in a moment.</p>}
        {!packs && !error && <p className="ds-boot-label">surfacing the packs…</p>}
        {packs?.map((p) => {
          const played = Array.from({ length: p.dives }, (_, i) => scores[packGameKey(p.id, i + 1)]);
          const next = played.findIndex((s) => s === undefined) + 1 || 1;
          const done = played.filter((s) => s !== undefined).length;
          return (
            <section key={p.id} className="pack-card ds-px">
              <div className="pack-head">
                <TierIcon tier="schooler" size={34} />
                <div>
                  <h2>{p.title.toUpperCase()}</h2>
                  <p>{p.blurb}</p>
                </div>
              </div>
              <p className="pack-progress">
                {done} of {p.dives} dives charted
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
              <Link href={`/packs/play?pack=${p.id}&dive=${next}`} prefetch={false} className="keep-diving">
                {done === p.dives ? "REPLAY DIVE #1" : `DIVE #${next} ▼`}
              </Link>
            </section>
          );
        })}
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
