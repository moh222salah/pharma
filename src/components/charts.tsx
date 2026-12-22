/** Small charts: plain elements, no chart library to ship to the till. */
"use client";

import { useState } from "react";

export function ShareBars({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="mb-1 flex justify-between gap-3">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{r.text}</span>
          </div>
          <div className="bar-track"><span className="bar-fill" style={{ width: `${(Math.max(0, r.value) / max) * 100}%`, animationDelay: `${i * 0.05}s` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Hours run left to right in both languages, the way a clock axis is read.
 *
 * The scale is the square root of the share, not the share itself. One busy hour in a
 * pharmacy day can be twenty times a quiet one, and on a linear scale every quiet hour
 * collapses into a line the eye reads as an empty chart. The square root keeps a slow
 * hour visible while the busy hour still stands tallest, and the exact figure is on the
 * bar's title for anyone who wants the number.
 */
export function HourColumns({ rows, peakLabel, peakText, invoicesLabel }: {
  rows: { hour: number; value: number; count: number; amountText: string; title: string }[];
  peakLabel?: string;
  peakText?: string;
  invoicesLabel?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  // A tap on a bar answers the question the bar raises: how much was that hour, and off how many
  // invoices. The rest dim so the chosen hour is the only thing in focus; tapping it again clears.
  const [picked, setPicked] = useState<number | null>(null);
  const chosen = picked === null ? null : rows.find((r) => r.hour === picked) ?? null;
  return (
    <div>
      {chosen ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11px]">
          <span className="text-muted">
            <span className="tabular-nums">{chosen.hour}:00</span>
            {" · "}
            <span className="font-semibold text-ink tabular-nums" dir="ltr">{chosen.amountText}</span>
            {invoicesLabel ? <span className="text-muted"> · {chosen.count} {invoicesLabel}</span> : null}
          </span>
          <button type="button" onClick={() => setPicked(null)} className="text-muted underline-offset-2 hover:underline">
            ✕
          </button>
        </div>
      ) : peakText ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11px] text-muted">
          <span>{peakLabel}</span>
          <span className="tabular-nums" dir="ltr">{peakText}</span>
        </div>
      ) : null}
      <div className="relative flex h-36 items-stretch gap-1 overflow-hidden border-b border-line sm:h-44 sm:gap-2" dir="ltr">
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-[12%] z-10 border-t border-dashed border-line" />
        {rows.map((r, i) => (
          <button
            type="button"
            key={r.hour}
            onClick={() => setPicked(picked === r.hour ? null : r.hour)}
            aria-pressed={picked === r.hour}
            className={`group flex min-w-0 flex-1 basis-0 flex-col items-center justify-end gap-1 rounded-t-md outline-none transition-opacity duration-200 focus-visible:ring-2 focus-visible:ring-accent/40 ${
              picked === null || picked === r.hour ? "opacity-100" : "opacity-35"
            }`}
            title={r.title}
          >
            {r.value > 0
              ? <div className={`col-bar w-full ${picked === r.hour ? "brightness-110" : ""}`} style={{ height: `${Math.sqrt(r.value / max) * 88}%`, minHeight: 4, animationDelay: `${i * 0.03}s` }} />
              : <span aria-hidden className="h-[2px] w-3/5 rounded-full bg-line" />}
            <span className={`text-[10px] tabular-nums ${picked === r.hour ? "font-semibold text-ink" : "text-muted"}`}>{r.hour}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The same column, read as a week: one bar a day, the weekday under it. */
export function WeekColumns({ rows }: { rows: { key: string; value: number; title: string; label: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex h-32 items-stretch gap-1.5 border-b border-line sm:h-36" dir="ltr">
      {rows.map((r, i) => (
        <div key={r.key} className="flex min-w-0 flex-1 basis-0 flex-col items-center justify-end gap-1" title={r.title}>
          <div className="col-bar" style={{ height: `${Math.sqrt(Math.max(0, r.value) / max) * 86}%`, minHeight: r.value ? 4 : 1, animationDelay: `${i * 0.04}s` }} />
          <span className="text-[10px] text-muted">{r.label}</span>
        </div>
      ))}
    </div>
  );
}
