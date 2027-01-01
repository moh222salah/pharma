"use client";

import { useEffect, useState } from "react";

/** A tab that has been open since before a publish keeps running the old build, and no deploy can
    reach into it. So the running page asks the server which commit it is, once a minute, and when
    the answer changes it says so in one line with a reload - never reloading by itself, because a
    cashier may be halfway through a sale. */
export function BuildWatcher({ locale }: { locale: string }) {
  const [stale, setStale] = useState<string | null>(null);
  useEffect(() => {
    let mine: string | null = null;
    let stop = false;
    async function ask() {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const body = await res.json();
        const version = typeof body?.version === "string" ? body.version : null;
        if (!version || version === "dev") return;
        if (!mine) { mine = version; return; }
        if (version !== mine && !stop) setStale(version.slice(0, 7));
      } catch { /* offline is the connection light's business, not this line's */ }
    }
    ask();
    const id = setInterval(ask, 60000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  if (!stale) return null;
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-[60] flex items-center justify-center gap-3 bg-ink px-4 py-2 text-[12.5px] font-semibold text-white"
         role="status" data-testid="build-update">
      <span>{locale === "ar" ? `فيه تحديث جديد (${stale})` : `A newer build is ready (${stale})`}</span>
      <button type="button" className="min-h-11 min-w-11 rounded-lg bg-white/15 px-3" onClick={() => window.location.reload()}
              data-testid="build-reload">
        {locale === "ar" ? "حدّث الآن" : "Reload"}
      </button>
    </div>
  );
}
