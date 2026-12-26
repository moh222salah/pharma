"use client";

import Link from "next/link";
import { t, type Locale } from "@/lib/i18n";
import type { NeedKey } from "./HomeInteractive";

export type TickerItem = { key: NeedKey; label: string; count: number; href: string; tone: "warn" | "danger" | "accent" };

/**
 * What needs a decision, moving past the eye in one line: an icon that names the block, then a strip
 * that carries each live count as a door. The strip moves only when there is more than one thing to
 * say and only when motion is allowed; it stops under the pointer, on focus, and for reduced motion
 * it becomes a row you scroll. Nothing here is a count that is not in the database.
 */
export function NeedsTicker({ locale, items, calm }: { locale: Locale; items: TickerItem[]; calm: string }) {
  if (!items.length) {
    return (
      <div className="needs-ticker" data-needs-calm>
        <span aria-hidden className="needs-ticker-icon is-calm">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
        </span>
        <p className="text-sm text-muted">{calm}</p>
      </div>
    );
  }
  const doubled = items.length > 2 ? [...items, ...items] : items;
  return (
    <div className="needs-ticker" data-needs-ticker>
      <span aria-hidden className="needs-ticker-icon">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l9 16H3z" />
          <path d="M12 9v4M12 16h.01" />
        </svg>
      </span>
      <div className="needs-ticker-viewport">
        <ul className={`needs-ticker-track ${items.length > 2 ? "is-moving" : "is-filling"}`}>
          {doubled.map((it, i) => (
            <li key={`${it.key}-${i}`} aria-hidden={i >= items.length}>
              <Link href={it.href} className={`needs-pill tone-${it.tone}`} tabIndex={i >= items.length ? -1 : undefined}>
                <span className="needs-pill-count" dir="ltr">{it.count}</span>
                <span className="needs-pill-label">{it.label}</span>
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <span className="sr-only">{t(locale, "needs_me_now")}</span>
    </div>
  );
}
