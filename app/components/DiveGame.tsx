"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DescentEngine, Plunge, Restored } from "@/lib/client/engine";
import { sfx } from "@/lib/client/audio";
import { getPrefs } from "@/lib/client/prefs";
import { isEndless } from "@/lib/game/packs";
import {
  clearGame,
  getPlayerId,
  loadCategory,
  loadGame,
  loadHistory,
  loadSeen,
  markSeen,
  newId,
  saveCategory,
  nextUnlimitedNumber,
  recordFinished,
  saveGame,
  statsFromHistory,
  type GameState,
  type HistoryEntry,
} from "@/lib/client/storage";
import { ANSWER_MS, MAX_ANSWER_LENGTH, PREVIEW_MS, ROUNDS_PER_DAY, TIERS } from "@/lib/game/tiers";
import type { DiveSet, Mode, RoundResult, SubmitResponse } from "@/lib/game/types";
import Correction, { type CorrectionState } from "./Correction";
import DiveStage from "./DiveStage";
import Intro from "./Intro";
import Results from "./Results";
import SiteMenu from "./SiteMenu";

function miss(prompt: { id: string; text: string }, raw: string | null, receipt?: string, quip?: string): RoundResult {
  return {
    promptId: prompt.id,
    promptText: prompt.text,
    rawAnswer: raw,
    answer: null,
    tier: null,
    score: 0,
    ...(quip ? { quip } : {}),
    ...(receipt ? { receipt } : {}),
  };
}

function subFor(r: RoundResult) {
  if (r.quip) return r.quip;
  if (r.tier) return TIERS[r.tier].blurb;
  return r.rawAnswer ? "never made it onto the reef." : "the clock beat you to it.";
}

function toRestored(r: RoundResult): Restored {
  return { answerText: r.answer ?? r.rawAnswer ?? "", tier: r.tier, points: r.score, sub: subFor(r) };
}

function toPlunge(r: RoundResult, total: number): Plunge {
  return { ...toRestored(r), newScore: total };
}

/** Bring a saved dive up to date with the clock (a round may have expired while away). */
function resume(g: GameState, set: DiveSet, now: number): GameState {
  const out = { ...g, results: [...g.results] };
  if (out.phase === "preview" && out.previewEndsAt !== null && now >= out.previewEndsAt) {
    out.phase = "answering";
    out.answerEndsAt = out.previewEndsAt + ANSWER_MS;
  }
  if (out.phase === "answering" && out.answerEndsAt !== null && now >= out.answerEndsAt) {
    out.results.push(miss(set.prompts[out.roundIndex], null));
    out.phase = "feedback";
    out.answerEndsAt = null;
  }
  return out;
}

type Props = {
  mode: Mode;
  archiveDay?: number;
  packId?: string;
  packDive?: number;
  /** room mode: the room's prompt set, already loaded by the lobby */
  roomSet?: DiveSet;
  /** drawn over the dive (e.g. the rivals panel) */
  overlay?: React.ReactNode;
  onResults?: (results: RoundResult[]) => void;
};

export default function DiveGame({ mode, archiveDay, packId, packDive, roomSet, overlay, onResults }: Props) {
  const [set, setSet] = useState<DiveSet | null>(null);
  const [game, setGameState] = useState<GameState | null>(null);
  const [history, setHistory] = useState<ReturnType<typeof loadHistory> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [input, setInput] = useState("");
  const [correction, setCorrection] = useState<CorrectionState>(null);
  const [rejected, setRejected] = useState<string | null>(null);
  const [rejectKey, setRejectKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [landed, setLanded] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  const gameRef = useRef<GameState | null>(null);
  const submittingRef = useRef(false);
  const submittedAt = useRef(0);
  const playerId = useRef("");
  const inputRef = useRef<HTMLInputElement>(null);
  const engine = useRef<DescentEngine | null>(null);
  const sync = useRef({ restored: false, round: -1, plunged: 0 });
  const [engineGen, setEngineGen] = useState(0);

  const onEngineReady = useCallback(() => {
    sync.current = { restored: false, round: -1, plunged: 0 };
    setEngineGen((n) => n + 1);
  }, []);

  const setGame = useCallback((g: GameState) => {
    gameRef.current = g;
    setGameState(g);
    if (g.phase !== "done") saveGame(g);
  }, []);

  // ---------- load ----------
  useEffect(() => {
    playerId.current = getPlayerId();
    let cancelled = false;
    (async () => {
      try {
        const hist = loadHistory();
        let s: DiveSet;
        let saved: GameState | null = null;
        if (mode === "room" && roomSet) {
          s = roomSet;
          saved = loadGame("room", s.date);
        } else if (mode === "unlimited") {
          saved = loadGame("unlimited", "unlimited");
          if (saved?.set && saved.phase !== "done") s = saved.set;
          else {
            saved = null;
            const r = await fetch("/api/unlimited", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ category: loadCategory(), seen: loadSeen() }),
            });
            if (!r.ok) throw new Error("Couldn't load a dive");
            s = await r.json();
          }
        } else {
          const url =
            mode === "daily"
              ? "/api/today"
              : mode === "pack"
                ? `/api/packs/${encodeURIComponent(packId ?? "")}/${packDive}`
                : `/api/archive/${archiveDay}`;
          const r = await fetch(url);
          if (!r.ok) {
            const body = await r.json().catch(() => null);
            throw new Error(body?.error ?? "Couldn't load today's puzzle");
          }
          s = await r.json();
          saved = loadGame(mode, s.date);
        }
        if (cancelled) return;
        setSet(s);
        setHistory(hist);

        const finished = mode !== "unlimited" ? hist[mode][s.date] : undefined;
        if (finished) {
          const g: GameState = {
            mode,
            runId: finished.runId,
            date: s.date,
            dayNumber: s.dayNumber,
            roundIndex: ROUNDS_PER_DAY - 1,
            phase: "done",
            previewEndsAt: null,
            answerEndsAt: null,
            results: finished.results,
          };
          gameRef.current = g;
          setGameState(g);
          return;
        }
        const fresh: GameState = {
          mode,
          runId: newId(),
          date: s.date,
          dayNumber: s.dayNumber,
          roundIndex: 0,
          phase: "intro",
          previewEndsAt: null,
          answerEndsAt: null,
          results: [],
          ...(mode === "unlimited" ? { set: s } : {}),
        };
        const g = resume(saved ?? fresh, s, Date.now());
        setNow(Date.now());
        setInput(g.phase === "answering" ? (g.draft ?? "") : "");
        setGame(g);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't load today's puzzle");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, archiveDay, packId, packDive, roomSet, reloadKey, setGame]);

  const phase = game?.phase;
  const reported = useRef(-1);
  useEffect(() => {
    if (!game || !onResults || game.results.length === reported.current) return;
    reported.current = game.results.length;
    onResults(game.results);
  }, [game, onResults]);

  // clock
  useEffect(() => {
    if (phase !== "preview" && phase !== "answering") return;
    const iv = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(iv);
  }, [phase]);

  useEffect(() => {
    if (phase === "answering") inputRef.current?.focus();
  }, [phase, game?.roundIndex]);

  // a request that never answers shouldn't freeze the dock
  useEffect(() => {
    if (!submitting) return;
    const t = setTimeout(() => {
      if (submittingRef.current) {
        submittingRef.current = false;
        setSubmitting(false);
        setRejected("signal lost. resend");
      }
    }, 13000);
    return () => clearTimeout(t);
  }, [submitting]);

  const prompt = set && game ? set.prompts[game.roundIndex] : null;

  const finishRound = useCallback(
    (r: RoundResult) => {
      const g = gameRef.current;
      if (!g || g.results.length !== g.roundIndex) return;
      setInput("");
      setCorrection(null);
      setRejected(null);
      setGame({ ...g, phase: "feedback", draft: "", previewEndsAt: null, answerEndsAt: null, results: [...g.results, r] });
    },
    [setGame],
  );

  const submit = useCallback(
    async (answer: string, final: boolean) => {
      const g = gameRef.current;
      if (!g || g.phase !== "answering" || !set || !prompt || submittingRef.current) return;
      submittingRef.current = true;
      submittedAt.current = Date.now();
      setSubmitting(true);
      setCorrection(null);
      setRejected(null);
      if (inputRef.current) engine.current?.submitFx(inputRef.current.getBoundingClientRect());
      const ac = new AbortController();
      const timeout = setTimeout(() => ac.abort(), 12000);
      try {
        const res = await fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify({
            mode,
            date: set.date,
            token: set.token,
            promptId: prompt.id,
            answer,
            previewCorrection: !final && !getPrefs().autoCorrect,
            playerId: playerId.current,
            runId: g.runId,
          }),
        });
        if (res.status === 403 && mode === "daily") {
          setStale(true);
          return;
        }
        if (!res.ok) {
          if (final) finishRound(miss(prompt, answer));
          else setRejected("signal lost. resend");
          return;
        }
        const data = (await res.json()) as SubmitResponse;
        const cur = gameRef.current;
        if (!cur || cur.phase !== "answering" || cur.roundIndex !== g.roundIndex) return;
        if ("correction" in data) {
          setInput(data.correction);
          setCorrection({ from: answer, to: data.correction });
          inputRef.current?.focus();
          return;
        }
        if (data.accepted) {
          finishRound({
            promptId: prompt.id,
            promptText: prompt.text,
            rawAnswer: answer,
            answer: data.answer,
            tier: data.tier,
            score: data.score,
            receipt: data.receipt,
            ...(data.quip ? { quip: data.quip } : {}),
          });
          return;
        }
        const late = cur.answerEndsAt !== null && Date.now() >= cur.answerEndsAt;
        if (final || late) {
          finishRound(miss(prompt, answer, "receipt" in data ? data.receipt : undefined, "rejectionReason" in data ? data.rejectionReason : undefined));
        } else {
          if ("checkSpelling" in data) setRejected("Check your spelling.");
          else {
            setRejected("rejectionReason" in data && data.rejectionReason ? `${data.rejectionReason} Try again.` : `"${answer}": no echo. try again`);
            if (getPrefs().clearRejected) setInput("");
          }
          inputRef.current?.focus();
          setRejectKey((k) => k + 1);
          engine.current?.rejectFx();
        }
      } catch {
        if (final) finishRound(miss(prompt, answer));
        else setRejected("signal lost. resend");
      } finally {
        clearTimeout(timeout);
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [mode, set, prompt, finishRound],
  );

  // phase transitions driven by the clock
  useEffect(() => {
    if (!game || !set) return;
    if (game.phase === "preview" && game.previewEndsAt !== null && now >= game.previewEndsAt) {
      const id = requestAnimationFrame(() => setGame({ ...game, phase: "answering", answerEndsAt: game.previewEndsAt! + ANSWER_MS }));
      return () => cancelAnimationFrame(id);
    }
    if (game.phase === "answering" && game.answerEndsAt !== null && now >= game.answerEndsAt) {
      if (submittingRef.current) {
        if (now >= Math.max(game.answerEndsAt, submittedAt.current) + 12000 && prompt) {
          const id = requestAnimationFrame(() => {
            submittingRef.current = false;
            setSubmitting(false);
            finishRound(miss(prompt, input.trim() || null));
          });
          return () => cancelAnimationFrame(id);
        }
        return;
      }
      const id = requestAnimationFrame(() => {
        const typed = input.trim();
        if (typed && prompt) submit(typed, true);
        else if (prompt) finishRound(miss(prompt, null));
      });
      return () => cancelAnimationFrame(id);
    }
  }, [now, game, set, input, prompt, submit, finishRound, setGame]);

  const startRound = useCallback(
    (i: number) => {
      const g = gameRef.current;
      if (g) setGame({ ...g, roundIndex: i, phase: "preview", previewEndsAt: Date.now() + PREVIEW_MS, answerEndsAt: null });
    },
    [setGame],
  );

  const next = useCallback(() => {
    const g = gameRef.current;
    if (!g || !set) return;
    if (g.roundIndex < ROUNDS_PER_DAY - 1) {
      startRound(g.roundIndex + 1);
      return;
    }
    const score = g.results.reduce((s, r) => s + r.score, 0);
    if (mode !== "unlimited") {
      const entry: HistoryEntry = {
        dayNumber: g.dayNumber,
        score,
        tiers: g.results.map((r) => r.tier ?? "miss"),
        results: g.results,
        runId: g.runId,
      };
      recordFinished(mode, g.date, entry);
      setHistory(loadHistory());
    }
    clearGame(mode);
    setGame({ ...g, phase: "done" });
  }, [mode, set, setGame, startRound]);

  // Enter moves on from a landed round
  useEffect(() => {
    if (!game || game.phase !== "feedback" || game.results.length === 0 || landed < game.results.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName))) return;
      if (document.querySelector('dialog[open], [role="dialog"]')) return;
      e.preventDefault();
      if (game.roundIndex < ROUNDS_PER_DAY - 1) sfx().play("descend");
      next();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [game, landed, next]);

  // keep the engine in step with the game state
  useEffect(() => {
    const e = engine.current;
    if (!game || !set || !e || engineGen === 0) return;
    const s = sync.current;
    const p = set.prompts[game.roundIndex];
    if (game.phase === "done") {
      if (s.round !== -2) {
        s.round = -2;
        s.restored = true;
        e.finale();
      }
      return;
    }
    if (!s.restored) {
      s.restored = true;
      if (game.phase === "intro") {
        e.intro();
        return;
      }
      const before = game.phase === "feedback" ? game.results.slice(0, -1) : game.results;
      e.restore(game.roundIndex, p?.text ?? "", before.map(toRestored));
      s.round = game.roundIndex;
      s.plunged = before.length;
      if (game.phase === "feedback" && game.results.length > 0) {
        const total = game.results.reduce((a, r) => a + r.score, 0);
        const n = game.results.length;
        e.showLanded(toPlunge(game.results[n - 1], total), () => setLanded((l) => Math.max(l, n)));
        s.plunged = n;
      }
      return;
    }
    if (game.phase === "preview" && s.round !== game.roundIndex && p) {
      s.round = game.roundIndex;
      e.descendToRound(game.roundIndex, p.text, 2400);
    }
    if (game.phase === "feedback" && s.plunged < game.results.length) {
      const n = game.results.length;
      s.plunged = n;
      const total = game.results.reduce((a, r) => a + r.score, 0);
      e.plunge(toPlunge(game.results[n - 1], total), () => setLanded((l) => Math.max(l, n)));
    }
  }, [game, set, engineGen]);

  // urgency glow + ticking in the last seconds
  useEffect(() => {
    if (!game) return;
    if (game.phase === "answering" && game.answerEndsAt !== null) {
      engine.current?.setUrgency(1 - Math.max(0, game.answerEndsAt - now) / ANSWER_MS);
    } else engine.current?.setUrgency(0);
  }, [now, game]);

  // save the draft so a reload keeps what was typed
  useEffect(() => {
    const g = gameRef.current;
    if (g && g.phase === "answering" && g.draft !== input) saveGame({ ...g, draft: input });
  }, [input]);

  // ---------- render ----------
  if (stale) {
    return (
      <Boot title="midnight passed" msg="A fresh dive went live while this tab sat open, so this one can no longer score.">
        <button onClick={() => location.reload()} className="ds-next-btn">
          DIVE INTO TODAY
        </button>
      </Boot>
    );
  }
  if (error) {
    return (
      <Boot title="no signal" msg={error}>
        <button onClick={() => location.reload()} className="ds-next-btn">
          RETRY
        </button>
      </Boot>
    );
  }
  if (!set || !game || !history) {
    return <Boot label="descending…" />;
  }

  const opts =
    mode === "unlimited"
      ? { tagline: "UNLIMITED ∞", subline: "7 prompts · 25 seconds each · dive as often as you like" }
      : mode === "archive"
        ? { tagline: `THE ARCHIVE · DIVE #${set.dayNumber}`, subline: "7 prompts · 25 seconds each · rarer answers sink deeper" }
        : mode === "pack" && set.pack
          ? { tagline: `${set.pack.tagline} · #${set.dayNumber}`, subline: `dive ${set.dayNumber} of ${set.pack.dives} · 7 prompts · 25 seconds each` }
        : { surfaceNote: set.dayNumber === 100 ? "100 days deep" : undefined };

  const stats = statsFromHistory(history.daily);

  if (game.phase === "done") {
    const entry: HistoryEntry =
      mode !== "unlimited" && history[mode][set.date]
        ? history[mode][set.date]
        : {
            dayNumber: game.dayNumber,
            score: game.results.reduce((s, r) => s + r.score, 0),
            tiers: game.results.map((r) => r.tier ?? "miss"),
            results: game.results,
            runId: game.runId,
          };
    return (
      <DiveStage key="done" ref={engine} phase="done" onReady={onEngineReady} opts={opts}>
        <SiteMenu />
        {overlay}
        <div className="ds-done">
          <div className="ds-done-inner">
            <Results
              mode={mode}
              set={set}
              entry={entry}
              stats={stats}
              onReplay={() => {
                clearGame("unlimited");
                setGameState(null);
                gameRef.current = null;
                setSet(null);
                setReloadKey((k) => k + 1);
              }}
            />
          </div>
        </div>
      </DiveStage>
    );
  }

  const last = game.results[game.results.length - 1];
  const hasLanded = landed >= game.results.length;
  const lastRound = game.roundIndex >= ROUNDS_PER_DAY - 1;
  const left = game.phase === "answering" && game.answerEndsAt !== null ? Math.max(0, game.answerEndsAt - now) : ANSWER_MS;
  const hot = game.phase === "answering" && left <= 3050;
  const previewLeft = game.phase === "preview" && game.previewEndsAt !== null ? Math.max(0, Math.ceil((game.previewEndsAt - now) / 1000)) : 0;

  return (
    <DiveStage key="dive" ref={engine} phase={game.phase} onReady={onEngineReady} opts={opts}>
      <SiteMenu />
      {overlay}
      {game.phase === "intro" && (
        <Intro
          mode={mode}
          dayNumber={set.dayNumber}
          streak={mode === "daily" && stats.gamesPlayed > 0 ? stats.currentStreak : undefined}
          category={isEndless(packId) ? loadCategory() : undefined}
          onCategory={(id) => {
            saveCategory(id);
            clearGame("pack");
            location.reload();
          }}
          onBegin={() => {
            sfx().play("begin");
            if (mode === "unlimited" && gameRef.current && !gameRef.current.dayNumber) {
              markSeen(set.prompts.map((p) => p.id), !!set.recycled);
              const n = nextUnlimitedNumber();
              gameRef.current = { ...gameRef.current, dayNumber: n, set: { ...set, dayNumber: n } };
              setSet({ ...set, dayNumber: n });
            }
            startRound(0);
          }}
        />
      )}
      {game.phase === "preview" && (
        <div className="ds-preview-pill ds-px">
          descending · the clock starts in <b>{previewLeft}</b>
        </div>
      )}
      {game.phase === "answering" && (
        <>
          <Correction correction={correction} />
          {rejected && (
            <div key={rejectKey} className="ds-reject ds-reject-shake" aria-live="polite">
              {rejected}
            </div>
          )}
          <form
            className={`ds-dock${hot ? " hot" : ""}`}
            onSubmit={(e) => {
              e.preventDefault();
              const t = input.trim();
              if (t && !submitting) submit(t, false);
            }}
          >
            <div className="ds-dock-inner">
              <div className="ds-sonar-wrap">
                <div className="ds-sonar-scope">
                  <div className={`ds-sweep${hot ? " hot" : ""}`} />
                </div>
                <div className={`ds-time-digits${hot ? " hot" : ""}`}>{Math.ceil(left / 1000)}</div>
              </div>
              <div className="ds-input-col">
                <input
                  ref={inputRef}
                  className="ds-input"
                  value={input}
                  aria-describedby={correction ? "answer-correction" : undefined}
                  onChange={(e) => {
                    if (submittingRef.current) return;
                    setInput(e.target.value);
                    setCorrection(null);
                    setRejected(null);
                    const r = inputRef.current?.getBoundingClientRect();
                    if (r) engine.current?.typeFx(r.left + 14 + Math.min(11 * e.target.value.length, r.width - 28), r.top);
                  }}
                  placeholder="type one answer…"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  enterKeyHint="send"
                  maxLength={MAX_ANSWER_LENGTH}
                  aria-label="Your answer"
                />
                <div className="ds-fuse">
                  <div className="ds-fuse-fill" style={{ transform: `scaleX(${left / ANSWER_MS})` }} />
                </div>
              </div>
              <button type="submit" disabled={!input.trim() || submitting} className="ds-dive-btn" onMouseDown={(e) => e.preventDefault()}>
                {submitting ? "…" : "DIVE"}
              </button>
            </div>
          </form>
        </>
      )}
      {game.phase === "feedback" && last && hasLanded && (
        <div className="ds-next-wrap">
          <button
            className="ds-next-btn"
            onClick={() => {
              if (!lastRound) sfx().play("descend");
              next();
            }}
          >
            {lastRound ? "SURFACE ▲" : "DESCEND ▼"}
          </button>
        </div>
      )}
    </DiveStage>
  );
}

function Boot({ title, msg, label, children }: { title?: string; msg?: string; label?: string; children?: React.ReactNode }) {
  return (
    <div className="ds-boot">
      <BootKrill />
      {label && <p className="ds-boot-label">{label}</p>}
      {title && <p className="ds-boot-title">{title}</p>}
      {msg && <p className="ds-boot-msg">{msg}</p>}
      {children}
    </div>
  );
}

function BootKrill() {
  const [src, setSrc] = useState("");
  useEffect(() => {
    import("@/lib/client/sprites").then((m) => setSrc(m.sprite("krill")));
  }, []);
  return src ? <img className="krill" src={src} alt="" width={64} height={64} /> : <span style={{ height: 64 }} />;
}
