"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { OPEN_SETTINGS, OPEN_WARDROBE } from "@/lib/client/prefs";
import Settings from "./Settings";
import Wardrobe from "./Wardrobe";

const px = (rects: [number, number, number, number][]) => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
    {rects.map(([x, y, w, h], i) => (
      <rect key={i} x={x} y={y} width={w} height={h} />
    ))}
  </svg>
);

export const ICONS: Record<string, ReactNode> = {
  daily: px([[7, 1, 2, 10], [3, 8, 2, 2], [11, 8, 2, 2], [5, 10, 2, 2], [9, 10, 2, 2], [3, 14, 10, 2]]),
  unlimited: px([[1, 6, 2, 4], [3, 4, 3, 2], [3, 10, 3, 2], [6, 6, 4, 4], [10, 4, 3, 2], [10, 10, 3, 2], [13, 6, 2, 4]]),
  archive: px([[5, 2, 6, 2], [3, 4, 2, 2], [11, 4, 2, 2], [1, 6, 2, 4], [13, 6, 2, 4], [3, 10, 2, 2], [11, 10, 2, 2], [5, 12, 6, 2], [1, 2, 2, 4], [3, 6, 2, 2], [7, 5, 2, 4], [9, 8, 2, 2]]),
  packs: px([[2, 2, 5, 5], [9, 2, 5, 5], [2, 9, 5, 5], [9, 9, 5, 5]]),
  settings: px([[6, 1, 4, 2], [6, 13, 4, 2], [1, 6, 2, 4], [13, 6, 2, 4], [3, 3, 10, 10], [2, 2, 2, 2], [12, 2, 2, 2], [2, 12, 2, 2], [12, 12, 2, 2]]),
  room: px([[1, 3, 5, 5], [10, 3, 5, 5], [0, 9, 7, 6], [9, 9, 7, 6]]),
  faq: px([[4, 1, 8, 2], [2, 3, 2, 3], [12, 3, 2, 4], [9, 7, 3, 2], [7, 9, 2, 2], [7, 13, 2, 2]]),
  wardrobe: px([[1, 3, 4, 2], [11, 3, 4, 2], [0, 5, 4, 4], [12, 5, 4, 4], [4, 1, 3, 2], [9, 1, 3, 2], [4, 3, 8, 12]]),
};

const TILES = [
  { href: "/", label: "DAILY DIVE", icon: "daily" },
  { href: "/unlimited/classic", label: "UNLIMITED", icon: "unlimited" },
  { href: "/archive", label: "ARCHIVE", icon: "archive" },
  { href: "/packs", label: "THEMED PACKS", icon: "packs" },
  { href: "/room", label: "MULTIPLAYER", icon: "room" },
];

export default function SiteMenu() {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<"settings" | "wardrobe" | null>(null);
  const path = usePathname();

  useEffect(() => {
    const s = () => setDialog("settings");
    const w = () => setDialog("wardrobe");
    addEventListener(OPEN_SETTINGS, s);
    addEventListener(OPEN_WARDROBE, w);
    return () => {
      removeEventListener(OPEN_SETTINGS, s);
      removeEventListener(OPEN_WARDROBE, w);
    };
  }, []);

  useEffect(() => {
    if (!open && !dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setDialog(null);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, dialog]);

  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.replace("/classic", "")));

  return (
    <>
      <button type="button" className="site-menu-trigger" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 18 14" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
          <rect y="0" width="18" height="2" />
          <rect y="6" width="18" height="2" />
          <rect y="12" width="18" height="2" />
        </svg>
      </button>
      {open && (
        <div className="site-menu-backdrop" onClick={() => setOpen(false)}>
          <nav className="site-menu" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
            <div className="site-menu-head">
              <div>
                <p className="site-menu-brand">KRILLION</p>
                <p className="site-menu-title">MENU</p>
              </div>
              <button type="button" className="panel-close" aria-label="Close menu" onClick={() => setOpen(false)}>
                X
              </button>
            </div>
            <p className="fathom">
              <span>dive in</span>
            </p>
            <div className="menu-grid">
              {TILES.map((t) => (
                <Link key={t.href} href={t.href} prefetch={false} className={current(t.href) ? "menu-tile on" : "menu-tile"} onClick={() => setOpen(false)}>
                  {ICONS[t.icon]}
                  <span>{t.label}</span>
                </Link>
              ))}
              <button
                type="button"
                className="menu-tile"
                onClick={() => {
                  setOpen(false);
                  setDialog("wardrobe");
                }}
              >
                {ICONS.wardrobe}
                <span>WARDROBE</span>
              </button>
              <button
                type="button"
                className="menu-tile"
                onClick={() => {
                  setOpen(false);
                  setDialog("settings");
                }}
              >
                {ICONS.settings}
                <span>SETTINGS</span>
              </button>
              <Link href="/faq" prefetch={false} className={current("/faq") ? "menu-tile on" : "menu-tile"} onClick={() => setOpen(false)}>
                {ICONS.faq}
                <span>FAQ</span>
              </Link>
            </div>
            <p className="site-menu-foot">one in a krillion.</p>
          </nav>
        </div>
      )}
      {dialog === "settings" && <Settings onClose={() => setDialog(null)} onWardrobe={() => setDialog("wardrobe")} />}
      {dialog === "wardrobe" && <Wardrobe onClose={() => setDialog(null)} />}
    </>
  );
}
