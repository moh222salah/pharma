"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { t, type Locale } from "@/lib/i18n";
import { failedOperationsCount, pendingCount } from "@/lib/offline";

type Counts = { low_stock: number; expiring: number; out_of_stock: number };

/**
 * The bell reads the shop's own numbers: stock at or under its minimum, batches inside the
 * expiry warning, sales the server refused, and what is still waiting to sync. A count is
 * only shown when there is something behind it.
 */
export function NotificationBell({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  const [counts, setCounts] = useState<Counts>({ low_stock: 0, expiring: 0, out_of_stock: 0 });
  const [refused, setRefused] = useState(0);
  const [pending, setPending] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as Counts;
          if (alive) setCounts({ low_stock: data.low_stock ?? 0, expiring: data.expiring ?? 0, out_of_stock: data.out_of_stock ?? 0 });
        }
      } catch { /* offline: the local numbers below still speak */ }
      if (alive) {
        setRefused(await failedOperationsCount());
        setPending(await pendingCount());
      }
    };
    load();
    const id = window.setInterval(load, 60000);
    const onSync = () => { load(); };
    window.addEventListener("pharma:sync", onSync);
    window.addEventListener("pharma:queued", onSync);
    const onClick = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", onClick);
    return () => { alive = false; window.clearInterval(id); window.removeEventListener("pharma:sync", onSync); window.removeEventListener("pharma:queued", onSync); window.removeEventListener("mousedown", onClick); };
  }, []);

  const total = refused + counts.low_stock + counts.expiring;
  const rows = [
    refused ? { key: "notif_refused", n: refused, href: "/pos", tone: "danger" } : null,
    counts.low_stock ? { key: "notif_low_stock", n: counts.low_stock, href: "/stock", tone: "warn" } : null,
    counts.expiring ? { key: "notif_expiring", n: counts.expiring, href: "/stock/expiry", tone: "warn" } : null,
    pending ? { key: "notif_pending", n: pending, href: "/pos", tone: "muted" } : null,
  ].filter(Boolean) as { key: string; n: number; href: string; tone: string }[];

  return (
    <div className="relative" ref={box}>
      <button
        type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        aria-label={t(locale, "notifications")} data-testid="header-bell"
        className={compact
          ? "relative grid h-10 w-10 place-items-center rounded-full transition-transform active:scale-95"
          : "relative grid h-11 w-11 place-items-center rounded-full text-ink transition-colors hover:bg-surface-2"}
      >
        {compact ? (
          <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-accent/10 text-accent ring-1 ring-accent/20">
            <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6.5 9.5a5.5 5.5 0 1111 0c0 3.2 1.2 4.6 1.9 5.3.3.3.1.9-.3.9H4.9c-.4 0-.6-.6-.3-.9.7-.7 1.9-2.1 1.9-5.3z" />
              <path d="M10 18.5a2.2 2.2 0 004 0" />
            </svg>
          </span>
        ) : null}
        <svg viewBox="0 0 24 24" className={compact ? "hidden" : "h-[18px] w-[18px]"} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 9.5a5.5 5.5 0 1111 0c0 3.2 1.2 4.6 1.9 5.3.3.3.1.9-.3.9H4.9c-.4 0-.6-.6-.3-.9.7-.7 1.9-2.1 1.9-5.3z" />
          <path d="M10 18.5a2.2 2.2 0 004 0" />
        </svg>
        {total > 0 ? (
          <span className="absolute end-1.5 top-1.5 grid min-w-[1.05rem] place-items-center rounded-full bg-danger px-1 text-[10px] font-extrabold leading-[1.15rem] text-white" data-testid="header-bell-count">
            {total > 99 ? "99+" : total}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute end-0 top-[calc(100%+0.4rem)] z-[60] w-[17rem] rounded-2xl border border-line bg-surface p-1.5 shadow-pop" data-testid="bell-panel">
          <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-muted">{t(locale, "notifications")}</div>
          {rows.length ? rows.map((r) => (
            <Link key={r.key} href={`/${locale}${r.href}`} onClick={() => setOpen(false)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[12.5px] hover:bg-surface-2">
              <span className="min-w-0 truncate">{t(locale, r.key as never)}</span>
              <span className={`shrink-0 rounded-full px-2 text-[11px] font-extrabold ${r.tone === "danger" ? "bg-danger/10 text-danger" : r.tone === "warn" ? "bg-warn/15 text-warn" : "bg-surface-2 text-muted"}`}>{r.n}</span>
            </Link>
          )) : <p className="px-2.5 py-3 text-center text-[11.5px] text-muted">{t(locale, "notif_none")}</p>}
        </div>
      ) : null}
    </div>
  );
}
