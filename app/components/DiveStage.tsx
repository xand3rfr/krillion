"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from "react";
import { createDescentEngine, type DescentEngine, type EngineOptions } from "@/lib/client/engine";
import { OPEN_SETTINGS, OPEN_WARDROBE } from "@/lib/client/prefs";
import { ICONS } from "./SiteMenu";

type Props = {
  phase: string;
  opts?: EngineOptions;
  onReady?: () => void;
  children?: ReactNode;
};

/** Hosts the descent engine and layers the React UI (dock, buttons, results) on top. */
const DiveStage = forwardRef<DescentEngine | null, Props>(function DiveStage(
  { phase, opts, onReady, children },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<DescentEngine | null>(null);
  const ready = useRef(onReady);
  const options = useRef(opts);
  useEffect(() => {
    ready.current = onReady;
  });

  useEffect(() => {
    if (!host.current) return;
    const e = createDescentEngine(host.current, options.current);
    engine.current = e;
    ready.current?.();
    return () => {
      e.destroy();
      engine.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => {
    // Forward every call to whichever engine is currently mounted.
    return new Proxy({} as DescentEngine, {
      get: (_t, key: keyof DescentEngine) =>
        (...args: unknown[]) =>
          (engine.current?.[key] as ((...a: unknown[]) => unknown) | undefined)?.(...args),
    });
  }, []);

  return (
    <div className="ds-root" data-phase={phase} data-world="ocean">
      <div ref={host} style={{ position: "absolute", inset: 0 }} />
      <button type="button" className="ds-side-btn gear" aria-label="Open settings" onClick={() => dispatchEvent(new Event(OPEN_SETTINGS))}>
        {ICONS.settings}
      </button>
      <button type="button" className="ds-side-btn shirt" aria-label="Open wardrobe" onClick={() => dispatchEvent(new Event(OPEN_WARDROBE))}>
        {ICONS.wardrobe}
      </button>
      {children}
    </div>
  );
});

export default DiveStage;
