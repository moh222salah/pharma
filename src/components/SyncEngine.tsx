"use client";

import { useEffect } from "react";
import { flushOutbox } from "@/lib/sync-client";
import { pendingCount } from "@/lib/offline";

/** Central reconnect coordinator for every durable offline operation. */
export function SyncEngine() {
  useEffect(() => {
    let alive = true;
    let draining = false;
    let backoff = 1000;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const announce = async () => {
      const pending = await pendingCount().catch(() => 0);
      if (alive) window.dispatchEvent(new CustomEvent("pharma:sync", { detail: { pending } }));
      return pending;
    };

    async function registerBackgroundSync() {
      if (!("serviceWorker" in navigator)) return;
      try {
        const registration = await navigator.serviceWorker.ready as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        await registration.sync?.register("pharma-outbox");
      } catch {
        // The foreground reconnect and retry loop is the fallback on unsupported browsers.
      }
    }

    function schedule(ms: number) {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void drain();
      }, ms);
    }

    async function drain() {
      if (!alive || draining || !navigator.onLine) return;
      draining = true;
      try {
        const queued = await pendingCount().catch(() => 0);
        if (queued > 0) await registerBackgroundSync();
        const result = await flushOutbox();
        await announce();
        if (result.retryablePending > 0 && !result.unauthorized) {
          schedule(backoff);
          backoff = Math.min(backoff * 2, 5000);
        } else {
          backoff = 1000;
        }
      } catch {
        schedule(backoff);
        backoff = Math.min(backoff * 2, 5000);
      } finally {
        draining = false;
      }
    }

    const onOnline = () => {
      backoff = 1000;
      void drain();
    };
    const onOffline = () => { void announce(); };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        backoff = 1000;
        void drain();
      }
    };
    const onQueued = () => { void drain(); };
    const onWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "pharma:sync-complete" || event.data?.type === "pharma:sync-attention") {
        void announce();
        if (event.data.type === "pharma:sync-complete") void drain();
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("pharma:queued", onQueued);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pageshow", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage);

    const retry = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) void drain();
    }, 5000);

    void drain();

    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      window.clearInterval(retry);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("pharma:queued", onQueued);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pageshow", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onWorkerMessage);
    };
  }, []);

  return null;
}
