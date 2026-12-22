"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { Icon } from "./Icon";

export function NotificationMenu({ locale, variant = "header" }: { locale: Locale; variant?: "header" | "menu" }) {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({ expiry: 0, low_stock: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const total = counts.expiry + counts.low_stock;

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (alive) setCounts({ expiry: Number(data.expiry ?? 0), low_stock: Number(data.low_stock ?? 0) });
      } catch {
        // The menu remains available if live alert counts cannot be refreshed.
      }
    };
    load();
    const timer = window.setInterval(load, 60000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("mousedown", onPointer); window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={rootRef} className={`notification-menu ${variant === "menu" ? "is-inline" : ""}`}>
      <button type="button" onClick={() => setOpen((value) => !value)} className="btn-ghost btn-sm relative min-w-11"
        aria-label={t(locale, "notifications")} aria-expanded={open} aria-haspopup="true" data-testid="header-notifications" title={t(locale, "notifications")}>
        <Icon name="bell" />
        {variant === "menu" ? <span>{t(locale, "notifications")}</span> : null}
        {total > 0 ? <span className="notification-count">{total > 99 ? "99+" : total}</span> : null}
      </button>
      {open ? (
        <div className="notification-panel" role="menu">
          <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
            <strong className="text-sm">{t(locale, "notifications")}</strong><span className="text-[11px] text-muted tabular-nums">{total}</span>
          </div>
          <Link href={`/${locale}/today#expiry-alerts`} className="notification-item" onClick={() => setOpen(false)} role="menuitem">
            <span className="notification-dot is-warn" />
            <span className="min-w-0 flex-1"><strong>{t(locale, "near_expiry_list")}</strong><small>{locale === "ar" ? "دفعات خلال 90 يومًا من الانتهاء" : "Batches expiring within 90 days"}</small></span>
            <b className="notification-number">{counts.expiry}</b>
          </Link>
          <Link href={`/${locale}/today#low-stock-alerts`} className="notification-item" onClick={() => setOpen(false)} role="menuitem">
            <span className="notification-dot is-danger" />
            <span className="min-w-0 flex-1"><strong>{t(locale, "low_stock_list")}</strong><small>{locale === "ar" ? "أصناف عند الحد الأدنى أو أقل" : "Items at or below minimum stock"}</small></span>
            <b className="notification-number">{counts.low_stock}</b>
          </Link>
          <Link href={`/${locale}/audit`} className="notification-footer" onClick={() => setOpen(false)}>{locale === "ar" ? "فتح سجل النشاط" : "Open activity log"} <span aria-hidden>←</span></Link>
        </div>
      ) : null}
    </div>
  );
}
