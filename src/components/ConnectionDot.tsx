"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { unsentOps } from "@/lib/offline";
import { SyncIssues } from "./SyncIssues";

/**
 * Whether the cashier can actually reach the server, not merely whether the device has a network.
 * A phone on Wi-Fi with no route to us has navigator.onLine === true, so the heartbeat is what
 * decides: three seconds against /api/health, every 30 seconds, and immediately on regaining a
 * connection. It is a control, not a lamp: touching it opens what the state actually is — the
 * last round trip, how long it took, what is still waiting to sync, and a check on demand.
 */
export function ConnectionDot({ locale }: { locale: Locale }) {
  const [online, setOnline] = useState(true);
  const [checked, setChecked] = useState(false);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<string | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const box = useRef<HTMLDivElement>(null);

  async function beat() {
    setBusy(true);
    const started = Date.now();
    if (!navigator.onLine) { setOnline(false); setChecked(true); setMs(null); setAt(new Date().toISOString()); setBusy(false); return; }
    try {
      const ctrl = new AbortController();
      const id = setTimeout(() => ctrl.abort(), 3000);
      const res = await fetch("/api/health", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(id);
      setOnline(res.ok);
      setMs(Date.now() - started);
    } catch {
      setOnline(false);
      setMs(null);
    }
    setChecked(true);
    setAt(new Date().toISOString());
    setBusy(false);
    try { setPending((await unsentOps()).length); } catch { setPending(null); }
  }

  useEffect(() => {
    beat();
    timer.current = setInterval(beat, 30000);
    const onUp = () => { beat(); };
    const onDown = () => { setOnline(false); setChecked(true); };
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    const onSync = () => { unsentOps().then((rows) => setPending(rows.length)).catch(() => {}); };
    window.addEventListener("pharma:sync", onSync);
    const onClick = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", onClick);
    return () => {
      if (timer.current) clearInterval(timer.current);
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
      window.removeEventListener("pharma:sync", onSync);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const label = online ? t(locale, "conn_online") : t(locale, "conn_offline");
  const when = at ? new Date(at).toLocaleTimeString(locale === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";

  return (
    <div className="relative shrink-0" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`${label} — ${t(locale, "conn_details")}`}
        data-testid="connection-dot"
        data-online={online ? "1" : "0"}
        className={`conn-pill press-soft ${online ? "is-on" : "is-off"}`}
      >
        <span aria-hidden className={`conn-dot ${online ? "is-on" : "is-off"} ${checked && online ? "is-live" : ""} ${busy ? "is-syncing" : ""}`} />
        <span className="hidden text-[11px] font-semibold sm:inline">{checked ? label : "…"}</span>
        {pending ? <span className="conn-pending" aria-hidden>{pending}</span> : null}
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-30" aria-hidden onClick={() => setOpen(false)} />
          <div className="pop-in absolute end-0 top-full z-40 mt-1 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-line bg-surface p-3 shadow-pop" role="dialog" aria-label={t(locale, "conn_details")} data-testid="connection-panel">
            <div className="flex items-center gap-2">
              <span aria-hidden className={`conn-dot ${online ? "is-on" : "is-off"}`} />
              <span className="text-sm font-semibold">{label}</span>
            </div>
            <dl className="mt-2 space-y-1 text-[11.5px]">
              <div className="flex justify-between gap-2"><dt className="text-muted">{t(locale, "conn_last_check")}</dt><dd className="tabular-nums">{when}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">{t(locale, "conn_latency")}</dt><dd className="tabular-nums">{ms === null ? "—" : `${ms} ms`}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">{t(locale, "conn_pending")}</dt><dd className="tabular-nums">{pending === null ? "—" : pending}</dd></div>
            </dl>
            <SyncIssues locale={locale} />
            <button type="button" className="btn btn-sm mt-2 w-full" onClick={beat} disabled={busy} data-testid="connection-check">
              {busy ? t(locale, "conn_checking") : t(locale, "conn_check_now")}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
