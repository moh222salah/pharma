"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

/**
 * Whether the till can actually reach the server, not merely whether the device has a network.
 * A phone on Wi-Fi with no route to us has navigator.onLine === true, so the heartbeat is what
 * decides: three seconds against /api/health, every 30 seconds, and immediately on regaining a
 * connection. Green and pulsing when the round trip answers; a flat red dot when it does not.
 */
export function ConnectionDot({ locale }: { locale: Locale }) {
  const [online, setOnline] = useState(true);
  const [checked, setChecked] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let alive = true;
    async function beat() {
      if (!navigator.onLine) { if (alive) { setOnline(false); setChecked(true); } return; }
      try {
        const ctrl = new AbortController();
        const id = setTimeout(() => ctrl.abort(), 3000);
        const res = await fetch("/api/health", { cache: "no-store", signal: ctrl.signal });
        clearTimeout(id);
        if (alive) { setOnline(res.ok); setChecked(true); }
      } catch {
        if (alive) { setOnline(false); setChecked(true); }
      }
    }
    beat();
    timer.current = setInterval(beat, 30000);
    const onUp = () => { beat(); };
    const onDown = () => { setOnline(false); setChecked(true); };
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      alive = false;
      if (timer.current) clearInterval(timer.current);
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  const label = online ? t(locale, "conn_online") : t(locale, "conn_offline");
  return (
    <span
      className="relative grid h-11 w-11 shrink-0 place-items-center"
      title={label}
      data-testid="connection-dot"
      data-online={online ? "1" : "0"}
    >
      {online ? (
        <span aria-hidden className="conn-ring absolute h-2.5 w-2.5 rounded-full bg-success" />
      ) : null}
      <span aria-hidden className={`relative h-2.5 w-2.5 rounded-full ${online ? "bg-success" : "bg-danger"}`} />
      <span className="sr-only" aria-live="polite" data-testid="connection-label">{checked ? label : label}</span>
    </span>
  );
}
