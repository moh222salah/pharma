/** Small charts: plain elements, no chart library to ship to the cashier. */
"use client";

import { useState } from "react";

export function ShareBars({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    /* The name owns a line of its own: at a quarter of the page a name and its figures on one
       line either truncate the name or collide with the label above. The figures sit beside the
       bar, which is the thing they measure. */
    <ul className="flex h-full flex-col justify-between gap-3 text-sm">
      {rows.map((r, i) => (
        <li key={i} className="min-w-0">
          <p className="mb-1 text-[13px] leading-snug">{r.label}</p>
          <div className="flex items-center gap-2">
            <div className="bar-track flex-1"><span className="bar-fill" style={{ width: `${(Math.max(0, r.value) / max) * 100}%`, animationDelay: `${i * 0.05}s` }} /></div>
            <span className="shrink-0 text-[11px] tabular-nums text-muted">{r.text}</span>
          </div>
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
  const niceMax = niceCeil(max);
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
      {/* A bar without a scale is a shape, not a reading. The axis names the top of the plot and
          the half-way line, and the bars are drawn against it, so one hour of trade is measured
          rather than guessed at from a slab that fills the panel. */}
      <div className="flex justify-center gap-1.5" dir="ltr">
        <div className="relative h-36 w-9 shrink-0 sm:h-44" aria-hidden>
          {[niceMax, niceMax / 2, 0].map((v) => (
            <span key={v} className="absolute end-0 -translate-y-1/2 text-[10px] tabular-nums leading-none text-muted"
                  style={{ top: `${(1 - v / niceMax) * 100}%` }}>{axisFmt(v)}</span>
          ))}
        </div>
        {/* The plot is as wide as the hours it carries: a two-hour day drawn across a third of
            the page is an empty rectangle with two slivers in it. */}
        <div className="min-w-0 flex-1" style={{ maxWidth: rows.length * 56 + 16 }}>
          <div className="relative flex h-36 items-stretch justify-center gap-1 border-b border-line sm:h-44 sm:gap-2">
            {/* Grid lines at the axis heights, quiet: the eye reads the bar against the tick. */}
            {[0, 0.5, 1].map((g) => (
              <span key={g} aria-hidden className="pointer-events-none absolute inset-x-0 z-0 border-t"
                    style={{ top: `${g * 100}%`, borderColor: "rgb(var(--ink) / .05)" }} />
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
                className={`group relative flex min-w-0 flex-1 basis-0 items-end justify-center rounded-t-md outline-none transition-opacity duration-200 focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  picked === null || picked === r.hour ? "opacity-100" : "opacity-35"
                }`}
                /* One hour of trade must not become a slab the width of the panel: a bar keeps a
                   bar's width at any viewport, and the plot area keeps its air. */
                style={{ maxWidth: 44 }}
                title={r.title}
              >
                {r.value > 0
                  ? <div className={`col-bar w-full ${picked === r.hour ? "brightness-110" : ""}`} style={{ height: `${(r.value / niceMax) * 100}%`, minHeight: 4, animationDelay: `${i * 0.03}s` }} />
                  : <span aria-hidden className="mb-0 h-[2px] w-3/5 rounded-full bg-line" />}
              </button>
            ))}
          </div>
          <div className="mt-1 flex justify-center gap-1 sm:gap-2">
            {rows.map((r) => (
              <span key={r.hour} style={{ maxWidth: 44 }}
                    className={`min-w-0 flex-1 basis-0 text-center text-[10px] tabular-nums ${picked === r.hour ? "font-semibold text-ink" : "text-muted"}`}>{r.hour}</span>
            ))}
          </div>
          {/* The reading under each bar: the hour's own value, compact, so the chart is measured
              without a tap. The axis still names the top of the plot. */}
          <div className="mt-0.5 flex justify-center gap-1 sm:gap-2" dir="ltr">
            {rows.map((r) => (
              <span key={r.hour} style={{ maxWidth: 44 }}
                    className={`min-w-0 flex-1 basis-0 text-center text-[9px] tabular-nums ${r.value > 0 ? "text-muted" : "text-muted/40"}`}>
                {r.value > 0 ? axisFmt(r.value) : "—"}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A scale that ends on a number a person reads: 1, 2, 2.5, 5 or 10 times a power of ten. */
function niceCeil(v: number) {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return m * p;
}
/** Axis money as a cashier reads it at a glance: 1.2k rather than 1,234.00. */
function axisFmt(v: number) {
  if (v >= 1000) return `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `${Math.round(v)}`;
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
    <div dir="ltr" className="flex h-full flex-col">
      <div className="mb-2 flex items-baseline gap-2" aria-live="polite">
        <span className="text-xl font-bold tabular-nums">{chosen.amountText}</span>
        <span className="text-xs text-muted">{chosen.label}</span>
      </div>
      <div className="relative min-h-40 flex-1">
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
      <div className="flex pt-0.5" dir="ltr">
        {rows.map((r, i) => (
          <span key={r.key} className={`flex-1 text-center text-[9px] tabular-nums ${picked === i ? "text-ink" : "text-muted"}`}>
            {r.value > 0 ? axisFmt(r.value) : "—"}
          </span>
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
    <div className="flex h-full flex-wrap items-center justify-center gap-4">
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
                    className={`press-soft flex min-h-[44px] w-full items-center gap-2 rounded-lg px-2 text-start ${picked === i ? "bg-surface-2" : ""}`}>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SLICE[(r.color ?? i) % SLICE.length] }} />
              <span className="min-w-0 flex-1 leading-tight">{r.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink">{r.text}</span>
              <span className="w-9 shrink-0 text-end text-xs tabular-nums text-muted">{sum > 0 ? Math.round((Math.max(0, r.value) / sum) * 100) : 0}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
