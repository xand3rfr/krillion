"use client";

import { setPref, usePrefs, type Prefs } from "@/lib/client/prefs";

const ROWS: { key: Exclude<keyof Prefs, "character">; title: string; desc: string }[] = [
  { key: "lowPower", title: "LOW-POWER MODE", desc: "Fewer drifting particles and paused background loops. Easier on old phones." },
  { key: "colorblind", title: "COLORBLIND MODE", desc: "Brighter labels and tier colours that are easier to tell apart." },
  { key: "answerCorrections", title: "ANSWER CORRECTIONS", desc: "Show a likely spelling fix before it scores. Off scores it straight away." },
  { key: "clearRejected", title: "CLEAR REJECTED ENTRIES", desc: "Empty the answer box when an answer bounces." },
  { key: "shareLink", title: "SHARE LINK", desc: "Add a link to the game under copied results." },
];

export default function Settings({ onClose, onWardrobe }: { onClose: () => void; onWardrobe: () => void }) {
  const prefs = usePrefs();
  return (
    <div className="panel-backdrop" onClick={onClose}>
      <div className="panel" role="dialog" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <div className="panel-top">
          <p className="site-menu-title small">SETTINGS</p>
          <button type="button" className="panel-close" aria-label="Close settings" onClick={onClose}>
            X
          </button>
        </div>
        {ROWS.map((r) => (
          <div key={r.key} className="pref-row">
            <div>
              <p className="pref-title">{r.title}</p>
              <p className="pref-desc">{r.desc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs[r.key]}
              aria-label={r.title.toLowerCase()}
              className={prefs[r.key] ? "toggle on" : "toggle"}
              onClick={() => setPref(r.key, !prefs[r.key])}
            >
              <span>{prefs[r.key] ? "ON" : "OFF"}</span>
            </button>
          </div>
        ))}
        <p className="fathom">
          <span>your buddy</span>
        </p>
        <button type="button" className="panel-wide-btn" onClick={onWardrobe}>
          OPEN WARDROBE →
        </button>
      </div>
    </div>
  );
}
