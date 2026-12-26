"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/**
 * Re-read the screen from the server. The band says when it was last read, and this is how a
 * person asks for a newer reading; the icon turns only while the request is in flight, and the
 * turn is dropped for anyone who asked for reduced motion.
 */
export function RefreshButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [spinning, setSpinning] = useState(false);
  function go() {
    setSpinning(true);
    start(() => {
      router.refresh();
      window.setTimeout(() => setSpinning(false), 600);
    });
  }
  return (
    <button
      type="button"
      onClick={go}
      disabled={pending}
      data-testid="hero-refresh"
      className="hero-dash-refresh press-soft"
      aria-label={label}
      title={label}
    >
      <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 ${spinning ? "motion-safe:animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
      <span className="sr-only">{label}</span>
    </button>
  );
}
