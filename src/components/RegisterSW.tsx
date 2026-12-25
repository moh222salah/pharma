"use client";

import { useEffect } from "react";

/**
 * Registers the service worker and makes sure the cashier screen itself is cached,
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

        // The cashier screen is the one that has to open with no connection at all.
        const lang = document.documentElement.lang || "ar";
        for (const route of ["pos", "shifts"]) {
          const url = new URL(`/${lang}/${route}`, window.location.origin).toString();
          if (url === window.location.href) continue;
          const res2 = await fetch(url, { cache: "reload" });
          if (res2.ok) await cache.put(url, res2.clone());
        }
        document.documentElement.dataset.shellCached = "1";
      } catch {
        /* offline-first is best effort here; the cashier still works in the current tab */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
