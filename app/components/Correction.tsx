export type CorrectionState = { from: string; to: string } | null;

/** "Did you mean" panel shown above the dock when the server suggests a spelling. */
export default function Correction({ correction }: { correction: CorrectionState }) {
  if (!correction) return null;
  return (
    <div className="ds-correction" aria-live="polite">
      <div id="answer-correction" className="ds-preview-pill ds-correction-panel ds-px">
        <span>“{correction.from}”</span> <span className="ds-correction-arrow">→</span>{" "}
        <b>“{correction.to}”</b>
        <span className="ds-correction-hint">submit again to confirm · or edit</span>
      </div>
    </div>
  );
}
