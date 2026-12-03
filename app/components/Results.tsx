"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getPlayerId, setReveal, type HistoryEntry, type Stats } from "@/lib/client/storage";
import { buildArchiveShareText, buildShareText, buildUnlimitedShareText, withShareLink } from "@/lib/game/share";
import { SCORE_BANDS, TIERS, TIER_IDS, bandFor, type TierId } from "@/lib/game/tiers";
import type { AnswerSheetEntry, DiveSet, Mode, RoundResult } from "@/lib/game/types";
import TierIcon from "./TierIcon";

type Props = {
  mode: Mode;
  set: DiveSet;
  entry: HistoryEntry;
  stats: Stats;
  onReplay: () => void;
};

type Standing = { betterThan: number; dist: number[] | null; sample: number };

export default function Results({ mode, set, entry, stats, onReplay }: Props) {
  const score = entry.results.reduce((s, r) => s + r.score, 0);
  const [reveal, setRevealToken] = useState<string | null>(entry.reveal ?? null);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [popularity, setPopularity] = useState<Record<string, Record<string, number>> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [countdown, setCountdown] = useState("");

  // Tell the server we finished: it checks the receipts, returns our standing and an answer-sheet token.
  useEffect(() => {
    let live = true;
    fetch("/api/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        date: set.date,
        setToken: set.token,
        playerId: getPlayerId(),
        runId: entry.runId,
        score,
        record: true,
        receipts: entry.results.map((r) => r.receipt).filter(Boolean),
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d) return;
        if (typeof d.reveal === "string") {
          setRevealToken(d.reveal);
          if (mode !== "unlimited") setReveal(mode, set.date, d.reveal);
        }
        if (typeof d.betterThan === "number") setStanding({ betterThan: d.betterThan, dist: Array.isArray(d.dist) ? d.dist : null, sample: d.sample });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode, set.date, set.token, entry.runId, entry.results, score]);

  useEffect(() => {
    if (mode !== "daily") return;
    let live = true;
    const load = () =>
      fetch(`/api/answer-popularity?date=${encodeURIComponent(set.date)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => live && d?.date === set.date && setPopularity(d.prompts))
        .catch(() => {});
    load();
    const iv = setInterval(load, 45_000);
    return () => {
      live = false;
      clearInterval(iv);
    };
  }, [mode, set.date]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setCanShare(typeof navigator !== "undefined" && !!navigator.share));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const end = new Date(set.resetsAt).getTime();
    const tick = () => {
      const ms = end - Date.now();
      if (ms <= 0) return setCountdown("ready");
      const h = Math.floor(ms / 3_600_000);
      const m = Math.floor((ms % 3_600_000) / 60_000);
      const s = Math.floor((ms % 60_000) / 1000);
      setCountdown([h, m, s].map((v) => String(v).padStart(2, "0")).join(":"));
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [set.resetsAt]);

  const tiers = entry.results.map((r) => r.tier ?? "miss");
  const shareText = () => {
    const text =
      mode === "daily"
        ? buildShareText(set.dayNumber, score, tiers)
        : mode === "archive"
          ? buildArchiveShareText(set.dayNumber, score, tiers)
          : buildUnlimitedShareText(set.dayNumber, score, tiers);
    return withShareLink(text, location.origin, mode === "archive" ? `/archive/${set.dayNumber}` : mode === "unlimited" ? "/unlimited/classic" : "");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  const share = async () => {
    try {
      await navigator.share({ text: shareText() });
    } catch {}
  };
  const avg = stats.gamesPlayed ? Math.round(stats.totalScore / stats.gamesPlayed) : 0;
  const heading = mode === "unlimited" ? `Unlimited #${set.dayNumber}` : mode === "archive" ? `Archive dive #${set.dayNumber}` : `Dive #${set.dayNumber} complete`;

  return (
    <div className="results">
      <div>
        <div className="results-head">
          <span className="ds-done-krill">KRILLION</span>
          <span className="results-kicker">{heading}</span>
        </div>
        <div className="results-score">
          <span className="results-score-num">{score}</span>
          <span className="results-score-depth">-{(score * 10).toLocaleString("en-US")}m</span>
        </div>
        {standing?.dist ? (
          <Histogram dist={standing.dist} score={score} betterThan={standing.betterThan} />
        ) : standing ? (
          <p className="results-better">better than {formatPercent(standing.betterThan)}% of today&apos;s players</p>
        ) : null}
      </div>

      <DiveLog results={entry.results} />

      <section>
        <p className="fathom">
          <span>the bearing</span>
        </p>
        <ul className="results-list">
          {SCORE_BANDS.map((b) => (
            <li key={b.min} className="bearing-row">
              <TierIcon tier={b.tier} size={17} />
              <span className="bearing-range" style={{ color: TIERS[b.tier].color }}>
                {b.range}
              </span>
              <span className={bandFor(score) === b ? "bearing-verdict on" : "bearing-verdict"}>{b.verdict}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="results-actions">
        <div className="results-row">
          <button onClick={copy} className="btn-descend results-grow">
            {copied ? "Copied ✓" : "Copy result"}
          </button>
          {canShare && (
            <button onClick={share} className="btn-quiet" aria-label="Share via apps">
              Share…
            </button>
          )}
        </div>
        {mode === "unlimited" ? (
          <button className="keep-diving" onClick={onReplay}>
            DIVE AGAIN ∞
          </button>
        ) : (
          <Link href="/unlimited/classic" prefetch={false} className="keep-diving">
            KEEP DIVING ∞
          </Link>
        )}
        <div className="results-col">
          {mode !== "daily" && (
            <Link href="/" prefetch={false} className="btn-quiet results-self-start">
              DAILY DIVE →
            </Link>
          )}
          <Link href="/archive" prefetch={false} className="btn-quiet results-self-start">
            ARCHIVE ⟲
          </Link>
        </div>
      </div>

      <section>
        <p className="fathom">
          <span>the catch</span>
          <span className="fathom-depth">tap a round for every answer</span>
        </p>
        <ul className="results-list">
          {entry.results.map((r, i) => {
            const counts = popularity?.[r.promptId];
            const others = r.answer && counts ? Math.max(0, (counts[r.answer] ?? 0) - 1) : null;
            const isOpen = open === r.promptId;
            return (
              <li key={r.promptId} className="catch-row">
                <button type="button" className="catch-btn" onClick={() => setOpen(isOpen ? null : r.promptId)} aria-expanded={isOpen}>
                  <span className="catch-num">{i + 1}</span>
                  <TierIcon tier={r.tier ?? "miss"} size={19} />
                  <span className="catch-body">
                    <span className="catch-prompt">{set.prompts.find((p) => p.id === r.promptId)?.text ?? r.promptText}</span>
                    <span className="catch-answer">{r.answer ?? (r.rawAnswer ? `"${r.rawAnswer}"` : "—")}</span>
                    {others !== null && (
                      <span className="catch-others" aria-live="polite">
                        <span>{others.toLocaleString()}</span> {others === 1 ? "other player" : "other players"} chose this
                      </span>
                    )}
                  </span>
                  <span className="catch-score" style={{ color: r.tier ? TIERS[r.tier].color : "var(--tier-miss)" }}>
                    {r.score}
                  </span>
                  <span className="catch-toggle">{isOpen ? "−" : "+"}</span>
                </button>
                {isOpen && <AnswerSheet mode={mode} set={set} promptId={r.promptId} mine={r.answer} reveal={reveal} counts={counts} />}
              </li>
            );
          })}
        </ul>
      </section>

      {mode === "daily" && (
        <section>
          <p className="fathom">
            <span>logbook</span>
          </p>
          <p className="logbook">
            streak <b>{stats.currentStreak}</b> · played <b>{stats.gamesPlayed}</b> · avg <b>{avg}</b> · best <b>{stats.bestScore}</b>
          </p>
        </section>
      )}

      <p className="next-dive">
        next dive in <span>{countdown}</span>
        {countdown === "ready" && (
          <button onClick={() => location.reload()} className="next-dive-refresh">
            refresh
          </button>
        )}
      </p>
    </div>
  );
}

function formatPercent(v: number) {
  if (v > 0 && v < 1) return "<1";
  if (v > 99 && v < 100) return ">99";
  return String(Math.round(v));
}

function Histogram({ dist, score, betterThan }: { dist: number[]; score: number; betterThan: number }) {
  const max = Math.max(1, ...dist);
  const mine = Math.min(dist.length - 1, Math.floor((score / 700) * dist.length));
  return (
    <div className="histo">
      <div className="histo-bars">
        {dist.map((n, i) => (
          <div key={i} className={i === mine ? "histo-bar you" : "histo-bar"} style={{ height: `${Math.max(2, (n / max) * 100)}%` }} />
        ))}
        <span className="histo-you" style={{ left: `${(Math.min(score, 700) / 700) * 100}%` }}>
          YOU
        </span>
      </div>
      <div className="histo-axis">
        {[0, 100, 200, 300, 400, 500, 600, 700].map((v) => (
          <span key={v} style={{ left: `${(v / 700) * 100}%` }}>
            {v}
          </span>
        ))}
      </div>
      <p className="results-better">better than {formatPercent(betterThan)}% of today&apos;s players</p>
    </div>
  );
}

function DiveLog({ results }: { results: RoundResult[] }) {
  return (
    <div>
      <p className="fathom">
        <span>dive log</span>
        <span className="fathom-depth">deeper = rarer</span>
      </p>
      <div className="divelog">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <div key={f}>
            <div className="divelog-rule" style={{ top: `${f * 100}%`, opacity: f === 0 ? 1 : 0.5 }} aria-hidden />
            <span className="divelog-tick" style={{ top: `${f * 100}%` }}>
              {f === 0 ? "0m" : `-${f * 100}`}
            </span>
          </div>
        ))}
        <div className="divelog-cols">
          {results.map((r, i) => {
            const t = r.tier ? TIERS[r.tier] : null;
            const depth = t ? t.depth : 0.03;
            const color = t ? t.color : "var(--tier-miss)";
            return (
              <div key={r.promptId} className="divelog-col">
                <div className="divelog-line" style={{ height: `calc(${depth * 100}% - 8px)`, background: `linear-gradient(180deg, transparent, ${color})` }} aria-hidden />
                <div className="divelog-pin" style={{ top: `${depth * 100}%`, animationDelay: `${i * 90}ms` }} title={`Round ${i + 1}: ${r.answer ?? "miss"}, ${r.score} pts`}>
                  <TierIcon tier={r.tier ?? "miss"} size={19} glow={!!t} />
                </div>
                <span className="divelog-num">{i + 1}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div style={{ height: 20 }} />
    </div>
  );
}

function AnswerSheet({
  mode,
  set,
  promptId,
  mine,
  reveal,
  counts,
}: {
  mode: Mode;
  set: DiveSet;
  promptId: string;
  mine: string | null;
  reveal: string | null;
  counts?: Record<string, number>;
}) {
  const [state, setState] = useState<{ status: "loading" | "error" | "ready"; answers?: AnswerSheetEntry[] }>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (!reveal) return;
    let live = true;
    fetch("/api/answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, date: set.date, token: set.token, promptId, reveal }),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => live && setState({ status: "ready", answers: d.answers }))
      .catch(() => live && setState({ status: "error" }));
    return () => {
      live = false;
    };
  }, [mode, set.date, set.token, promptId, reveal, attempt]);

  if (!reveal || state.status === "loading") {
    return (
      <p className="sheet-status" role="status">
        surfacing the answer sheets…
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <p className="sheet-status" role="status">
        answer sheet lost at sea{" "}
        <button
          type="button"
          className="underline"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((a) => a + 1);
          }}
        >
          Retry
        </button>
      </p>
    );
  }
  const q = filter.trim().toLowerCase();
  const answers = (state.answers ?? []).filter((a) => !q || a.answer.toLowerCase().includes(q));
  const byTier = new Map<TierId, AnswerSheetEntry[]>();
  for (const a of answers) byTier.set(a.tier, [...(byTier.get(a.tier) ?? []), a]);
  return (
    <div className="sheet">
      <input className="sheet-filter" placeholder={`search ${state.answers?.length ?? 0} answers`} value={filter} onChange={(e) => setFilter(e.target.value)} />
      {[...TIER_IDS].reverse().map((tier) => {
        const list = byTier.get(tier);
        if (!list?.length) return null;
        return (
          <div key={tier} className="sheet-tier">
            <p className="sheet-tier-name" style={{ color: TIERS[tier].color }}>
              <TierIcon tier={tier} size={15} /> {TIERS[tier].name} · {TIERS[tier].score} <span>({list.length})</span>
            </p>
            <p className="sheet-answers">
              {list.map((a, i) => (
                <span key={a.answer} className={a.answer === mine ? "sheet-mine" : undefined}>
                  {a.answer}
                  {counts?.[a.answer] ? <sup>{counts[a.answer]}</sup> : null}
                  {i < list.length - 1 ? " · " : ""}
                </span>
              ))}
            </p>
          </div>
        );
      })}
    </div>
  );
}
