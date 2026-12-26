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
        // A new build must reach him on the next navigation, never after a manual cache clear:
        // the worker script is checked with no HTTP cache, and a worker that takes over an
        // already-controlled page reloads it once so the shell, the chunks and the data all come
        // from the same build.
        const reg = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
        const hadController = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (!hadController) return;
          try {
            if (sessionStorage.getItem("pharma-sw-reloaded") === "1") return;
            sessionStorage.setItem("pharma-sw-reloaded", "1");
          } catch { /* private mode: reload without the guard, once per activation */ }
          if (document.visibilityState === "visible") window.location.reload();
        });
        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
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

        const cache = await caches.open("pharma-v2-pages");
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
