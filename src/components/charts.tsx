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
export function HourColumns({ rows, peakLabel, peakText, invoicesLabel, emptyLabel }: {
  rows: { hour: number; value: number; count: number; amountText: string; title: string }[];
  peakLabel?: string;
  peakText?: string;
  invoicesLabel?: string;
  emptyLabel?: string;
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
      <div className="relative flex h-36 items-stretch justify-center gap-1 overflow-hidden border-b border-line sm:h-44 sm:gap-2" dir="ltr">
        {/* Grid lines at three heights, quiet: the eye needs a scale even when the bars are few. */}
        {[0, 1, 2].map((g) => (
          <span key={g} aria-hidden className="pointer-events-none absolute inset-x-0 z-0 border-t"
                style={{ top: `${g * 33}%`, borderColor: "rgb(var(--ink) / .05)" }} />
        ))}
        {rows.every((r) => r.value === 0) ? (
          <div className="z-10 flex h-full w-full flex-col items-center justify-center gap-1 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-surface-2 text-muted" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M4 19V5M4 19h16M8 19v-6M12 19v-9M16 19v-4" /></svg>
            </span>
            <p className="text-xs text-muted">{emptyLabel ?? "—"}</p>
          </div>
        ) : null}
        {rows.map((r, i) => (
          <button
            type="button"
            key={r.hour}
            onClick={() => setPicked(picked === r.hour ? null : r.hour)}
            aria-pressed={picked === r.hour}
            className={`group flex min-w-0 flex-1 basis-0 flex-col items-center justify-end gap-1 rounded-t-md outline-none transition-opacity duration-200 focus-visible:ring-2 focus-visible:ring-accent/40 ${
              picked === null || picked === r.hour ? "opacity-100" : "opacity-35"
            }`}
            /* One hour of trade must not become a slab the width of the panel: a bar keeps a
               bar's width and the plot area keeps its air. */
            style={rows.length <= 6 ? { maxWidth: 64 } : undefined}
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

/** A week as a filled line. A tap or hover on a day reads that day's figure. */
export function TrendChart({ rows }: { rows: { key: string; value: number; label: string; amountText: string }[] }) {
  const [picked, setPicked] = useState(rows.length - 1);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const x = (i: number) => ((i + 0.5) / rows.length) * 100;
  const y = (v: number) => 92 - (Math.max(0, v) / max) * 80;
  const line = rows.map((r, i) => `${i ? "L" : "M"}${x(i)} ${y(r.value)}`).join(" ");
  const chosen = rows[picked] ?? rows[rows.length - 1];
  if (!chosen) return null;
  return (
    <div dir="ltr">
      <div className="mb-2 flex items-baseline gap-2" aria-live="polite">
        <span className="text-xl font-bold tabular-nums">{chosen.amountText}</span>
        <span className="text-xs text-muted">{chosen.label}</span>
      </div>
      <div className="relative h-40">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-accent" aria-hidden>
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".35" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L${x(rows.length - 1)} 100 L${x(0)} 100 Z`} fill="url(#trend-fill)" className="trend-area" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" className="trend-line" />
        </svg>
        <span aria-hidden className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-pop transition-all duration-300"
              style={{ left: `${x(picked)}%`, top: `${y(chosen.value)}%` }} />
        <div className="absolute inset-0 flex">
          {rows.map((r, i) => (
            <button type="button" key={r.key} onClick={() => setPicked(i)} onMouseEnter={() => setPicked(i)}
                    aria-label={`${r.label} ${r.amountText}`} aria-pressed={picked === i} className="h-full flex-1 rounded-md" />
          ))}
        </div>
      </div>
      <div className="flex border-t border-line pt-1">
        {rows.map((r, i) => (
          <span key={r.key} className={`flex-1 text-center text-[10px] ${picked === i ? "font-semibold text-ink" : "text-muted"}`}>{r.label}</span>
        ))}
      </div>
    </div>
  );
}

const SLICE = ["rgb(var(--accent))", "rgb(var(--success))", "rgb(var(--warn))", "rgb(var(--danger))", "rgb(139 92 246)", "rgb(var(--muted))"];

/** Shares of one whole. Tapping a slice or its name puts that share in the middle. */
export function Donut({ rows, totalLabel, totalText }: {
  rows: { label: string; value: number; text: string; color?: number }[];
  totalLabel: string;
  totalText: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const sum = rows.reduce((n, r) => n + Math.max(0, r.value), 0);
  let start = 0;
  const chosen = picked === null ? null : rows[picked];
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 42 42" className="donut h-full w-full -rotate-90">
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="rgb(var(--border) / .1)" strokeWidth="5" />
          {rows.map((r, i) => {
            const share = sum > 0 ? (Math.max(0, r.value) / sum) * 100 : 0;
            const offset = -start;
            start += share;
            return share > 0 ? (
              <circle key={i} cx="21" cy="21" r="15.915" fill="none" stroke={SLICE[(r.color ?? i) % SLICE.length]}
                      strokeWidth={picked === i ? 7 : 5} strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={offset}
                      className="cursor-pointer transition-all duration-300" onClick={() => setPicked(picked === i ? null : i)} />
            ) : null;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-5 text-center">
          <div className="truncate text-[11px] text-muted">{chosen ? chosen.label : totalLabel}</div>
          <div className="text-[12px] font-bold tabular-nums">{chosen ? chosen.text : totalText}</div>
        </div>
      </div>
      <ul className="min-w-[12rem] flex-1 space-y-1 text-sm">
        {rows.map((r, i) => (
          <li key={i}>
            <button type="button" onClick={() => setPicked(picked === i ? null : i)} aria-pressed={picked === i}
                    className={`press-soft flex min-h-[36px] w-full items-center gap-2 rounded-lg px-2 text-start ${picked === i ? "bg-surface-2" : ""}`}>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SLICE[(r.color ?? i) % SLICE.length] }} />
              <span className="min-w-0 flex-1 leading-tight">{r.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{sum > 0 ? Math.round((Math.max(0, r.value) / sum) * 100) : 0}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
