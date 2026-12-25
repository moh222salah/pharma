"use client";

import { useEffect, useState } from "react";
import { pendingCount } from "@/lib/offline";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Icon } from "./Icon";

export function SyncBadge({ locale }: { locale: Locale }) {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const count = await pendingCount().catch(() => 0);
      if (alive) {
        setOnline(navigator.onLine);
        setPending(count);
      }
    };
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<{ pending: number }>).detail;
      setOnline(navigator.onLine);
      if (typeof detail?.pending === "number") setPending(detail.pending);
      else void refresh();
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "pharma:sync-complete" || event.data?.type === "pharma:sync-attention") {
        void refresh();
      }
    };

    void refresh();
    window.addEventListener("pharma:sync", onSync);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage);
    return () => {
      alive = false;
      window.removeEventListener("pharma:sync", onSync);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      navigator.serviceWorker?.removeEventListener("message", onWorkerMessage);
    };
  }, []);

  if (!online) {
    return (
      <span className="badge-warn" data-testid="offline-badge">
        <Icon name="wifi_off" className="h-3.5 w-3.5" />
        {t(locale, "offline_badge")}
        {pending > 0 ? <span className="tabular-nums">· <span dir="ltr">{pending}</span></span> : null}
      </span>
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
