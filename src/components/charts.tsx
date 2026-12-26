/** The dashboard's four readings. Plain SVG and CSS, no chart library: the till's laptop is a
    cashier's machine, and a library that ships a half-megabyte to draw six slices is a library
    that makes the first paint slow for a person waiting at a counter. */
"use client";

import { useId, useState } from "react";

const SLICE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

/** Every gradient id carries the component's own uid, so two charts on one page never share a fill. */
function useUid(prefix: string) {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}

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
  const uid = useUid("hours");
  const max = Math.max(1, ...rows.map((r) => r.value));
  const niceMax = niceCeil(max);
  const [picked, setPicked] = useState<number | null>(null);
  const chosen = picked === null ? null : rows.find((r) => r.hour === picked) ?? null;
  return (
    <div>
      {chosen ? (
        <div className="chart-chip" aria-live="polite">
          <span className="tabular-nums" dir="ltr">{chosen.hour}:00</span>
          <b className="tabular-nums" dir="ltr">{chosen.amountText}</b>
          {invoicesLabel ? <span className="text-muted">{chosen.count} {invoicesLabel}</span> : null}
          <button type="button" onClick={() => setPicked(null)} aria-label="—" className="ms-auto text-muted">✕</button>
        </div>
      ) : peakText ? (
        <div className="chart-chip chart-chip-quiet">
          <span>{peakLabel}</span>
          <b className="tabular-nums" dir="ltr">{peakText}</b>
        </div>
      ) : null}

      <div className="flex justify-center gap-1.5" dir="ltr">
        <div className="relative h-36 w-9 shrink-0 sm:h-44" aria-hidden>
          {[niceMax, niceMax / 2, 0].map((v) => (
            <span key={v} className="absolute end-0 -translate-y-1/2 text-[10px] tabular-nums leading-none text-muted"
                  style={{ top: `${(1 - v / niceMax) * 100}%` }}>{axisFmt(v)}</span>
          ))}
        </div>
        <div className="min-w-0 flex-1" style={{ maxWidth: rows.length * 56 + 16 }}>
          <div className="relative flex h-36 items-stretch justify-center gap-1 border-b border-line sm:h-44 sm:gap-2">
            {[0, 0.5, 1].map((g) => (
              <span key={g} aria-hidden className="pointer-events-none absolute inset-x-0 z-0 border-t border-dashed"
                    style={{ top: `${g * 100}%`, borderColor: "rgb(var(--ink) / .07)" }} />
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
                onMouseEnter={() => setPicked(r.hour)}
                aria-pressed={picked === r.hour}
                className={`group relative flex min-w-0 flex-1 basis-0 items-end justify-center rounded-t-lg outline-none transition-opacity duration-200 focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  picked === null || picked === r.hour ? "opacity-100" : "opacity-30"
                }`}
                style={{ maxWidth: 44 }}
                title={r.title}
              >
                {r.value > 0 ? (
                  <div className={`chart-bar w-full ${picked === r.hour ? "is-picked" : ""}`}
                       style={{ height: `${(r.value / niceMax) * 100}%`, minHeight: 5, animationDelay: `${i * 0.045}s` }} />
                ) : <span aria-hidden className="mb-0 h-[2px] w-3/5 rounded-full bg-line" />}
              </button>
            ))}
            {/* One gradient for every bar in this chart: the same light falls on all of them. */}
            <svg aria-hidden width="0" height="0" className="absolute">
              <defs>
                <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="1" />
                  <stop offset="100%" stopColor="var(--chart-1)" stopOpacity=".45" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="mt-1 flex justify-center gap-1 sm:gap-2">
            {rows.map((r) => (
              <span key={r.hour} style={{ maxWidth: 44 }}
                    className={`min-w-0 flex-1 basis-0 text-center text-[10px] tabular-nums ${picked === r.hour ? "font-semibold text-ink" : "text-muted"}`}>{r.hour}</span>
            ))}
          </div>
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
  const uid = useUid("week");
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex h-32 items-stretch gap-1.5 border-b border-line sm:h-36" dir="ltr">
      <svg aria-hidden width="0" height="0" className="absolute">
        <defs>
          <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity=".4" />
          </linearGradient>
        </defs>
      </svg>
      {rows.map((r, i) => (
        <div key={r.key} className="flex min-w-0 flex-1 basis-0 flex-col items-center justify-end gap-1" title={r.title}>
          <div className="chart-bar" style={{ height: `${Math.sqrt(Math.max(0, r.value) / max) * 86}%`, minHeight: r.value ? 5 : 1,
                                             animationDelay: `${i * 0.04}s` }} />
          <span className="text-[10px] text-muted">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A week as a drawn line: the stroke draws itself, the area fades in under it, and the chosen
    day carries a guide line, a ring and a chip with its exact figure. */
export function TrendChart({ rows }: { rows: { key: string; value: number; label: string; amountText: string }[] }) {
  const uid = useUid("trend");
  const [picked, setPicked] = useState(rows.length - 1);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const x = (i: number) => ((i + 0.5) / rows.length) * 100;
  const y = (v: number) => 92 - (Math.max(0, v) / max) * 80;
  // A curve, not a ruler: a straight segment between two days reads as a fact about the hours
  // between them, and the shop never measured those.
  const pts = rows.map((r, i) => [x(i), y(r.value)] as const);
  let line = pts.length ? `M${pts[0][0]} ${pts[0][1]}` : "";
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1];
    const [cx, cy] = pts[i];
    const mx = (px + cx) / 2;
    line += ` C${mx} ${py} ${mx} ${cy} ${cx} ${cy}`;
  }
  const chosen = rows[picked] ?? rows[rows.length - 1];
  if (!chosen) return null;
  return (
    <div dir="ltr" className="flex h-full flex-col">
      <div className="mb-2 flex items-baseline gap-2" aria-live="polite">
        <span className="text-2xl font-bold tabular-nums tracking-tight">{chosen.amountText}</span>
        <span className="text-xs text-muted">{chosen.label}</span>
      </div>
      <div className="relative min-h-40 flex-1">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity=".38" />
              <stop offset="70%" stopColor="var(--chart-1)" stopOpacity=".06" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${uid}-stroke`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--chart-2)" />
              <stop offset="100%" stopColor="var(--chart-1)" />
            </linearGradient>
            <filter id={`${uid}-glow`} x="-20%" y="-40%" width="140%" height="200%">
              <feGaussianBlur stdDeviation="1.6" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <path d={`${line} L${x(rows.length - 1)} 100 L${x(0)} 100 Z`} fill={`url(#${uid}-area)`} className="trend-area" />
          <path d={line} fill="none" stroke="rgb(var(--chart-1))" strokeWidth="2.6" vectorEffect="non-scaling-stroke"
                strokeLinecap="round" strokeLinejoin="round" className="trend-line" pathLength={1} />
          <line x1={x(picked)} y1="0" x2={x(picked)} y2="100" stroke="rgb(var(--ink) / .18)" strokeWidth="1"
                strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </svg>
        <span aria-hidden className="chart-dot absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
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

/** Shares of one whole. Tapping a slice or its name lifts that arc and puts its share in the
    middle; the arcs sweep in on load and on any change of the data. */
export function Donut({ rows, totalLabel, totalText }: {
  rows: { label: string; value: number; text: string; color?: number }[];
  totalLabel: string;
  totalText: string;
}) {
  const uid = useUid("donut");
  const [picked, setPicked] = useState<number | null>(null);
  const sum = rows.reduce((n, r) => n + Math.max(0, r.value), 0);
  let start = 0;
  const chosen = picked === null ? null : rows[picked];
  return (
    <div className="flex h-full flex-wrap items-center justify-center gap-4">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 42 42" className="donut h-full w-full -rotate-90">
          <defs>
            {rows.map((r, i) => (
              <linearGradient key={i} id={`${uid}-g${i}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={`rgb(${SLICE[(r.color ?? i) % SLICE.length]})`} stopOpacity="1" />
                <stop offset="100%" stopColor={`rgb(${SLICE[(r.color ?? i) % SLICE.length]})`} stopOpacity=".62" />
              </linearGradient>
            ))}
          </defs>
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="rgb(var(--border) / .12)" strokeWidth="5.5" />
          {rows.map((r, i) => {
            const share = sum > 0 ? (Math.max(0, r.value) / sum) * 100 : 0;
            const offset = -start;
            start += share;
            return share > 0 ? (
              <circle key={i} cx="21" cy="21" r="15.915" fill="none" stroke={`url(#${uid}-g${i})`}
                      strokeWidth={picked === i ? 7.5 : 5.5} strokeLinecap="round"
                      strokeDasharray={`${Math.max(share - 0.6, 0.4)} ${100 - Math.max(share - 0.6, 0.4)}`} strokeDashoffset={offset}
                      className={`donut-arc cursor-pointer ${picked !== null && picked !== i ? "is-dim" : ""}`}
                      style={{ animationDelay: `${i * 90}ms` }}
                      onClick={() => setPicked(picked === i ? null : i)} />
            ) : null;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-6 text-center">
          <div className="truncate text-[11px] text-muted">{chosen ? chosen.label : totalLabel}</div>
          <div className="text-[13px] font-bold tabular-nums">{chosen ? chosen.text : totalText}</div>
        </div>
      </div>
      <ul className="min-w-[12rem] flex-1 space-y-0.5 text-sm">
        {rows.map((r, i) => (
          <li key={i}>
            <button type="button" onClick={() => setPicked(picked === i ? null : i)} onMouseEnter={() => setPicked(i)}
                    aria-pressed={picked === i}
                    className={`press-soft flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2 text-start transition-colors ${picked === i ? "bg-surface-2" : "hover:bg-surface-2/60"}`}>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: `rgb(${SLICE[(r.color ?? i) % SLICE.length]})`, boxShadow: `0 0 8px rgb(${SLICE[(r.color ?? i) % SLICE.length]} / .55)` }} />
              <span className="min-w-0 flex-1 truncate leading-tight">{r.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink">{r.text}</span>
              <span className="w-9 shrink-0 text-end text-xs tabular-nums text-muted">{sum > 0 ? Math.round((Math.max(0, r.value) / sum) * 100) : 0}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
