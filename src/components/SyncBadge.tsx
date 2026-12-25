"use client";

import { useCallback, useEffect, useState } from "react";
import { flushOutbox } from "@/lib/sync-client";
import { pendingCount } from "@/lib/offline";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Icon } from "./Icon";

export function SyncBadge({ locale }: { locale: Locale }) {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);

  const tick = useCallback(async () => {
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    if (navigator.onLine) {
      setBusy(true);
      try {
        await flushOutbox();
      } finally {
        setBusy(false);
      }
    }
    setPending(await pendingCount());
  }, []);

  useEffect(() => {
    tick();
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<{ pending: number }>).detail;
      setOnline(navigator.onLine);
      if (typeof detail?.pending === "number") setPending(detail.pending);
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

  if (!online) {
    return (
      <span className="badge-warn" data-testid="offline-badge">
        <Icon name="wifi_off" className="h-3.5 w-3.5" />
        {t(locale, "offline_badge")}
        {pending > 0 ? <span className="tabular-nums">· <span dir="ltr">{pending}</span></span> : null}
      </span>
    );
  }

  if (busy && pending > 0) return <span className="badge-muted">{t(locale, "syncing")}</span>;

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
