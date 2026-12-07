import Link from "next/link";
import { CATEGORIES } from "@/lib/game/categories";
import type { Mode } from "@/lib/game/types";

type Props = {
  mode: Mode;
  dayNumber: number;
  streak?: number;
  /** unlimited only: the chosen category */
  category?: string;
  onCategory?: (id: string) => void;
  onBegin: () => void;
};

export default function Intro({ mode, dayNumber, streak, category, onCategory, onBegin }: Props) {
  return (
    <div className="ds-intro">
      <div className="ds-intro-inner">
        <details className="ds-howto">
          <summary>how to play</summary>
          <ul>
            <li>{mode === "daily" ? "7 prompts a day. same for everyone." : mode === "pack" ? "7 prompts a dive. new dives keep coming." : "7 prompts a dive."}</li>
            <li>25 seconds to name one thing.</li>
            <li>rare answers score big. obvious ones float.</li>
            <li>the pick that feels clever? the school thought of it too.</li>
            <li>every point sinks you 10 metres. 700 is the trench.</li>
            <li>
              {mode === "unlimited"
                ? "dive as often as you like. no repeats until you've seen them all."
                : mode === "pack"
                  ? "each dive plays once. packs don't touch your daily streak."
                  : "one dive per day. no second chances."}
            </li>
          </ul>
        </details>
        {category !== undefined && onCategory && (
          <div className="ds-cats" role="radiogroup" aria-label="Category">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={category === c.id}
                className={category === c.id ? "ds-cat on" : "ds-cat"}
                onClick={() => category !== c.id && onCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="ds-intro-actions">
          {mode === "daily" && (
            <Link href="/packs" prefetch={false} className="ds-pack-promo ds-px">
              <span className="ds-pack-promo-tag">NEW · THEMED PACK</span>
              <span className="ds-pack-promo-title">SPORTS PACK</span>
              <span className="ds-pack-promo-sub">5 dives · leagues, legends, the long tail ▸</span>
            </Link>
          )}
          <button className="ds-begin-btn" onClick={onBegin}>
            ▼ BEGIN DESCENT ▼
          </button>
        </div>
        <div className="ds-intro-meta" style={{ flexWrap: "wrap" }}>
          <span>
            {mode === "unlimited" ? "unlimited ∞" : mode === "pack" && category !== undefined ? `endless dive #${dayNumber}` : mode === "pack" ? `pack dive #${dayNumber}` : `dive #${dayNumber}`}
            {streak !== undefined && <> · streak {streak}</>}
          </span>
          <div className="ds-intro-links">
            {mode !== "daily" && (
              <Link href="/" prefetch={false}>
                DAILY DIVE
              </Link>
            )}
            {mode === "pack" ? (
              <Link href="/packs" prefetch={false}>
                ALL PACKS
              </Link>
            ) : (
              <>
                <Link href="/archive" prefetch={false}>
                  ARCHIVE ⟲
                </Link>
                <Link href="/packs" prefetch={false}>
                  THEMED PACKS
                </Link>
                <Link href="/room" prefetch={false}>
                  MULTIPLAYER
                </Link>
              </>
            )}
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
