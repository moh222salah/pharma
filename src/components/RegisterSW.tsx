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

        // Wait for the worker to take control instead of reloading the page under the cashier.
        if (!navigator.serviceWorker.controller) {
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, 6000);
            navigator.serviceWorker.addEventListener("controllerchange", () => {
              window.clearTimeout(timer);
              resolve();
            }, { once: true });
          });
        }

        const cache = await caches.open("pharma-v1-pages");
        const res = await fetch(window.location.href, { cache: "reload" });
        if (res.ok) await cache.put(window.location.href, res.clone());

        // The till screen is the one that has to open with no connection at all.
        const till = new URL(`/${document.documentElement.lang || "ar"}/pos`, window.location.origin).toString();
        if (till !== window.location.href) {
          const tillRes = await fetch(till, { cache: "reload" });
          if (tillRes.ok) await cache.put(till, tillRes.clone());
        }
        document.documentElement.dataset.shellCached = "1";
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
