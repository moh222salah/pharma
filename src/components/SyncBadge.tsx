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
    if (typeof navigator === "undefined") return;
    const connected = navigator.onLine;
    setOnline(connected);
    let count = await pendingCount();
    if (count > 0 && "serviceWorker" in navigator) {
      try {
        const registration = await navigator.serviceWorker.ready as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        await registration.sync?.register("pharma-outbox");
      } catch {
        // Browsers without Background Sync continue through the foreground retry loop.
      }
    }
    if (connected && count > 0) {
      setBusy(true);
      try {
        await flushOutbox();
      } catch {
        // Keep the durable queue; the next reconnect, focus, or retry tick will try again.
      } finally {
        setBusy(false);
      }
      count = await pendingCount();
    }
    setPending(count);
  }, []);

  useEffect(() => {
    void tick();
    const onQueued = () => { void tick(); };
    const onOnline = () => { setOnline(true); void tick(); };
    const onOffline = () => setOnline(false);
    const onFocus = () => { if (document.visibilityState === "visible") void tick(); };
    const onWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "pharma:sync-complete" || event.data?.type === "pharma:sync-attention") {
        void tick();
      }
    };

    window.addEventListener("pharma:queued", onQueued);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage);

    // A short retry closes the gap when the OS reports connectivity before the API is reachable.
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void tick();
    }, 5000);

    return () => {
      window.clearInterval(id);
      window.removeEventListener("pharma:queued", onQueued);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      navigator.serviceWorker?.removeEventListener("message", onWorkerMessage);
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
