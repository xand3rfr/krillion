"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getPrefs } from "@/lib/client/prefs";
import { getPlayerId, setReveal, type HistoryEntry, type Stats } from "@/lib/client/storage";
import { buildArchiveShareText, buildPackShareText, buildShareText, buildUnlimitedShareText, withShareLink } from "@/lib/game/share";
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

export default function Results({ mode, set, entry, stats, onReplay }: Props) {
  const score = entry.results.reduce((s, r) => s + r.score, 0);
  const [reveal, setRevealToken] = useState<string | null>(entry.reveal ?? null);
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [countdown, setCountdown] = useState("");

  // Tell the server we finished: it checks the receipts and returns an answer-sheet token.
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
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode, set.date, set.token, entry.runId, entry.results, score]);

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
          : mode === "pack"
            ? buildPackShareText(set.pack?.title ?? "Pack", set.dayNumber, score, tiers)
            : buildUnlimitedShareText(set.dayNumber, score, tiers);
    const path =
      mode === "archive"
        ? `/archive/play?day=${set.dayNumber}`
        : mode === "unlimited"
          ? "/unlimited/classic"
          : mode === "pack"
            ? `/packs/play?pack=${set.pack?.id}&dive=${set.dayNumber}`
            : "";
    return getPrefs().shareLink ? withShareLink(text, location.origin, path) : text;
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
  const heading = mode === "room" ? `Room ${set.date.slice(5)} · dive complete` : mode === "pack" ? `${set.pack?.title} pack · dive #${set.dayNumber}` : mode === "unlimited" ? `Unlimited #${set.dayNumber}` : mode === "archive" ? `Archive dive #${set.dayNumber}` : `Dive #${set.dayNumber} complete`;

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
        ) : mode === "pack" && set.pack ? (
          set.dayNumber < set.pack.dives ? (
            <Link
              href={set.pack.id.startsWith("endless-") ? "/unlimited/classic" : `/packs/play?pack=${set.pack.id}&dive=${set.dayNumber + 1}`}
              prefetch={false}
              className="keep-diving"
            >
              NEXT DIVE #{set.dayNumber + 1} ▼
            </Link>
          ) : (
            <Link href="/packs" prefetch={false} className="keep-diving">
              PACK COMPLETE · ALL PACKS
            </Link>
          )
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
          <Link href="/packs" prefetch={false} className="btn-quiet results-self-start">
            THEMED PACKS →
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
            const isOpen = open === r.promptId;
            return (
              <li key={r.promptId} className="catch-row">
                <button type="button" className="catch-btn" onClick={() => setOpen(isOpen ? null : r.promptId)} aria-expanded={isOpen}>
                  <span className="catch-num">{i + 1}</span>
                  <TierIcon tier={r.tier ?? "miss"} size={19} />
                  <span className="catch-body">
                    <span className="catch-prompt">{set.prompts.find((p) => p.id === r.promptId)?.text ?? r.promptText}</span>
                    <span className="catch-answer">{r.answer ?? (r.rawAnswer ? `"${r.rawAnswer}"` : "—")}</span>
                  </span>
                  <span className="catch-score" style={{ color: r.tier ? TIERS[r.tier].color : "var(--tier-miss)" }}>
                    {r.score}
                  </span>
                  <span className="catch-toggle">{isOpen ? "−" : "+"}</span>
                </button>
                {isOpen && <AnswerSheet mode={mode} set={set} promptId={r.promptId} mine={r.answer} reveal={reveal} />}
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
}: {
  mode: Mode;
  set: DiveSet;
  promptId: string;
  mine: string | null;
  reveal: string | null;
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
