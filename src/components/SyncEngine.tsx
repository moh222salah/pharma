"use client";

import { useEffect } from "react";
import { flushOutbox } from "@/lib/sync-client";
import { pendingCount } from "@/lib/offline";

/**
 * The queue drains itself the moment the network is back, without a reload and without waiting
 * for the next poll: the browser's online event starts a drain, and so does a tab becoming
 * visible again. A drain runs until the queue is empty, backing off 1s, 2s, 4s up to 30s only
 * while it is failing, and it re-broadcasts the count so every badge on the screen updates in
 * place. It never drops a sale: an op leaves the outbox only when the server acks it, and the
 * server keys on the client's own op id, so a push that lands twice is a duplicate, not a second
 * sale.
 */
export function SyncEngine() {
  useEffect(() => {
    let alive = true;
    let draining = false;
    let backoff = 1000;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const announce = async () => {
      const pending = await pendingCount().catch(() => 0);
      window.dispatchEvent(new CustomEvent("pharma:sync", { detail: { pending } }));
      return pending;
    };

    async function drain() {
      if (!alive || draining || !navigator.onLine) return;
      draining = true;
      try {
        const res = await flushOutbox();
        await announce();
        if (res.pending > 0 && !res.unauthorized) {
          backoff = Math.min(backoff * 2, 30000);
          schedule(backoff);
        } else {
          backoff = 1000;
        }
      } catch {
        backoff = Math.min(backoff * 2, 30000);
        schedule(backoff);
      } finally {
        draining = false;
      }
    }

    function schedule(ms: number) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; drain(); }, ms);
    }

    const onOnline = () => { backoff = 1000; drain(); };
    const onVisible = () => { if (document.visibilityState === "visible") drain(); };
    const onQueued = () => drain();

    window.addEventListener("online", onOnline);
    window.addEventListener("pharma:queued", onQueued);
    document.addEventListener("visibilitychange", onVisible);
    // A slow safety net for a queue that failed while the tab stayed open; the events above do
    // the real work.
    const net = window.setInterval(() => { if (navigator.onLine) drain(); }, 20000);
    drain();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      window.clearInterval(net);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pharma:queued", onQueued);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
