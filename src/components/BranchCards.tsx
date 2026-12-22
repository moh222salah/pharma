import type { ReactNode } from "react";

/**
 * A branch's own number, with the one thing a bare counter cannot say: how much of the
 * whole it is. The bar is the share, the two figures underneath are what makes the
 * number up, and a figure that needs attention carries its own colour.
 */
export function BranchCard({
  title,
  value,
  share,
  metrics,
  index = 0,
  note,
  showShare = true,
}: {
  title: string;
  value: ReactNode;
  /** 0..1 of the largest branch on this screen. */
  share: number;
  metrics: { label: string; value: ReactNode; tone?: "warn" | "bad" | "ok" }[];
  index?: number;
  note?: string;
  /** A total is 100% of itself; it does not compete for a share. */
  showShare?: boolean;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, share)) * 100);
  return (
    <article
      className="metric-card card card-lift stagger-in flex h-full flex-col px-3.5 py-3 sm:px-4"
      style={{ "--i": index } as React.CSSProperties}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold leading-snug">{title}</h3>
        {showShare ? <span className="badge-muted shrink-0 tabular-nums" title={`${pct}%`}>{pct}%</span> : null}
      </div>
      <div className="mt-2 flex min-w-0 items-baseline text-[17px] font-semibold tabular-nums leading-tight tracking-tight sm:text-[22px]">
        {value}
      </div>
      <div className="metric-bar mt-3" aria-hidden>
        <span style={{ width: `${pct}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {metrics.map((m) => (
          <div key={m.label} className="min-w-0">
            <dt className="truncate text-muted">{m.label}</dt>
            <dd className={`mt-0.5 truncate tabular-nums font-semibold ${
              m.tone === "warn" ? "text-warn" : m.tone === "bad" ? "text-danger" : m.tone === "ok" ? "text-success" : ""
            }`}>{m.value}</dd>
          </div>
        ))}
      </dl>
      {note ? <p className="mt-2 text-[11px] text-muted">{note}</p> : null}
    </article>
  );
}
