"use client";

import { useEffect } from "react";

/**
 * Registers the service worker and makes sure the till screen itself is cached,
 * so the cashier can open it again with no connection at all.
 */
export function RegisterSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let cancelled = false;

    (async () => {
      try {
        await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        if (cancelled) return;

        // The worker caches what it controls; one reload puts this page under it.
        if (!navigator.serviceWorker.controller) {
          if (!sessionStorage.getItem("pharma-sw-reloaded")) {
            sessionStorage.setItem("pharma-sw-reloaded", "1");
            window.location.reload();
          }
          return;
        }

        const cache = await caches.open("pharma-v1-pages");
        const res = await fetch(window.location.href, { cache: "reload" });
        if (res.ok) await cache.put(window.location.href, res.clone());
      } catch {
        /* offline-first is best effort here; the till still works in the current tab */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
