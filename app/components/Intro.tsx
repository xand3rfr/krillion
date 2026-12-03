import Link from "next/link";
import type { Mode } from "@/lib/game/types";

type Props = { mode: Mode; dayNumber: number; streak?: number; onBegin: () => void };

export default function Intro({ mode, dayNumber, streak, onBegin }: Props) {
  return (
    <div className="ds-intro">
      <div className="ds-intro-inner">
        <details className="ds-howto">
          <summary>how to play</summary>
          <ul>
            <li>{mode === "daily" ? "7 prompts a day. same for everyone." : "7 prompts a dive."}</li>
            <li>25 seconds to name one thing.</li>
            <li>rare answers score big. obvious ones float.</li>
            <li>the pick that feels clever? the school thought of it too.</li>
            <li>every point sinks you 10 metres. 700 is the trench.</li>
            <li>{mode === "unlimited" ? "dive as often as you like." : "one dive per day. no second chances."}</li>
          </ul>
        </details>
        <div className="ds-intro-actions">
          <button className="ds-begin-btn" onClick={onBegin}>
            ▼ BEGIN DESCENT ▼
          </button>
        </div>
        <div className="ds-intro-meta" style={{ flexWrap: "wrap" }}>
          <span>
            {mode === "unlimited" ? "unlimited ∞" : `dive #${dayNumber}`}
            {streak !== undefined && <> · streak {streak}</>}
          </span>
          <div className="ds-intro-links">
            {mode !== "daily" && (
              <Link href="/" prefetch={false}>
                DAILY DIVE
              </Link>
            )}
            <Link href="/archive" prefetch={false}>
              ARCHIVE ⟲
            </Link>
            {mode !== "unlimited" && (
              <Link href="/unlimited/classic" prefetch={false}>
                UNLIMITED ∞
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
