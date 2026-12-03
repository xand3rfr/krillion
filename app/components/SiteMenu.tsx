"use client";

import Link from "next/link";
import { useState } from "react";

const LINKS = [
  { href: "/", label: "Daily dive" },
  { href: "/unlimited/classic", label: "Unlimited" },
  { href: "/archive", label: "Archive" },
  { href: "/packs", label: "Themed packs" },
  { href: "/faq", label: "FAQ" },
];

export default function SiteMenu() {
  const [open, setOpen] = useState(false);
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
          <nav className="site-menu ds-px" onClick={(e) => e.stopPropagation()} aria-label="Site">
            <div className="site-menu-head">
              <span className="ds-done-krill">KRILLION</span>
              <button type="button" className="site-menu-close" aria-label="Close menu" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>
            <p className="site-menu-tag">one in a krillion.</p>
            <ul>
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} prefetch={false} onClick={() => setOpen(false)}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </>
  );
}
