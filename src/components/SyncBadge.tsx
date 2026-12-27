"use client";

import { useCallback, useEffect, useState } from "react";
import { flushOutbox } from "@/lib/sync-client";
import { failedSales, pendingCount, retrySale } from "@/lib/offline";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Icon } from "./Icon";

/** `refusedOnly` is the strip under the header: it shows nothing until a sale has been refused,
    and leaves the draining to SyncEngine. */
export function SyncBadge({ locale, refusedOnly = false }: { locale: Locale; refusedOnly?: boolean }) {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [refused, setRefused] = useState(0);
  const [busy, setBusy] = useState(false);

  // A refused sale waits for a person. This is that person's control: it re-sends every refused
  // sale under a fresh op id and drains again, instead of leaving a red line nobody can act on.
  const retryAll = async () => {
    setBusy(true);
    try {
      const rows = await failedSales();
      for (const r of rows) await retrySale(r.client_id);
      window.dispatchEvent(new CustomEvent("pharma:queued"));
      await flushOutbox();
    } finally {
      setBusy(false);
      await tick();
    }
  };

  const tick = useCallback(async () => {
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    if (navigator.onLine && !refusedOnly) {
      setBusy(true);
      try {
        await flushOutbox();
      } finally {
        setBusy(false);
      }
    }
    setPending(await pendingCount());
    setRefused((await failedSales()).length);
  }, [refusedOnly]);

  useEffect(() => {
    tick();
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<{ pending: number }>).detail;
      setOnline(navigator.onLine);
      if (typeof detail?.pending === "number") setPending(detail.pending);
      void failedSales().then((rows) => setRefused(rows.length));
    };
    window.addEventListener("pharma:sync", onSync);
    const id = window.setInterval(tick, 15000);
    const onOnline = () => tick();
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("pharma:sync", onSync);
    };
  }, [tick]);

  if (refusedOnly && refused === 0) return null;

  if (!online && !refusedOnly) {
    return (
      <span className="badge-warn" data-testid="offline-badge">
        <Icon name="wifi_off" className="h-3.5 w-3.5" />
        {t(locale, "offline_badge")}
        {pending > 0 ? <span className="tabular-nums">· <span dir="ltr">{pending}</span></span> : null}
      </span>
    );
  }

  if (busy && pending > 0 && !refusedOnly) return <span className="badge-muted">{t(locale, "syncing")}</span>;

  // A sale the server refused is not waiting to go: it is parked on the device until a person
  // fixes it. The badge says so instead of claiming everything is synced.
  if (refused > 0) {
    return (
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("pharma:unsent"))} disabled={busy} data-testid="refused-badge"
              title={`${t(locale, "refused_title")} · ${t(locale, "refused_retry")}`}
              className={refusedOnly ? "badge-bad no-print mx-auto my-1 flex min-h-11 w-fit" : "badge-bad"}>
        <Icon name="returns" className="h-3.5 w-3.5" />
        {t(locale, "notif_refused")} · <span dir="ltr">{refused}</span>
        <span className="underline underline-offset-2">{t(locale, "refused_retry")}</span>
      </button>
    );
  }

  if (pending > 0) {
    return (
      <span className="badge-warn animate-shimmer" data-testid="pending-badge">
        <Icon name="wifi" className="h-3.5 w-3.5" />
        {t(locale, "pending_badge")} · <span dir="ltr">{pending}</span>
      </span>
    );
  }

  return (
    <span className="badge-ok whitespace-nowrap">
      <Icon name="check" className="h-3.5 w-3.5" />
      {t(locale, "synced_all")}
    </span>
  );
}
