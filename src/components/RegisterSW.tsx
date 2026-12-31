"use client";

import { useEffect } from "react";
import { tellWorker } from "@/lib/pwa";

/**
 * Makes sure the screens that work offline are stored, so the cashier can open them again with no
 * connection at all. Registration and updates live in PwaShell, on every screen.
 */
export function RegisterSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let cancelled = false;

    (async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
        await navigator.serviceWorker.ready;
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
        if (cancelled) return;
        const lang = document.documentElement.lang || "ar";
        const urls = ["pos", "shifts"].map((route) => new URL(`/${lang}/${route}`, window.location.origin).toString());
        await tellWorker({ type: "WARM", urls }, 20000);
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
