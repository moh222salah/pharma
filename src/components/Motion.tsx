"use client";

import { useEffect, useRef, useState } from "react";

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function format(locale: string, value: number, decimals: number) {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * A number that arrives instead of appearing. The final string is rendered invisibly
 * underneath the live one, so the box keeps its width and nothing around it shifts
 * (CLS stays at zero). prefers-reduced-motion renders the final value immediately, and
 * a screen reader is told the final value once, not every frame.
 */
export function CountUp({
  value,
  locale = "ar",
  decimals = 0,
  duration = 620,
  className = "",
}: {
  value: number | string;
  locale?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const target = typeof value === "string" ? Number(value) : value;
  const safe = Number.isFinite(target) ? target : 0;
  const finalText = format(locale, safe, decimals);
  const [shown, setShown] = useState(safe);
  const from = useRef(0);

  useEffect(() => {
    if (reduced() || safe === from.current) {
      from.current = safe;
      setShown(safe);
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(origin + (safe - origin) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = safe;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [safe, duration]);

  return (
    <span className={`count-box tabular-nums ${className}`} dir="ltr" aria-label={finalText}>
      <span className="invisible" aria-hidden="true">{finalText}</span>
      <span aria-hidden="true">{format(locale, shown, decimals)}</span>
    </span>
  );
}

/**
 * Marks a list so its children settle in one after another. CSS does the work;
 * this only hands each child its index.
 */
export function Stagger({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`stagger ${className}`}>{children}</div>;
}
