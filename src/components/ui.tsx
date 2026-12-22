import Link from "next/link";
import type { ReactNode } from "react";
import { PageIcon } from "./PageIcon";
import { CountUp } from "./Motion";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <PageIcon />
        <div className="min-w-0">
          <h1 className="h1">{title}</h1>
          {subtitle ? <p className="muted mt-0.5">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/**
 * A counter value in money. The number and the currency are separate spans, so a six-figure
 * amount keeps its padding: the number shrinks with the card and the currency rides along as a
 * small suffix instead of pushing the value past the border.
 */
export function MoneyValue({ amount, locale }: { amount: number | string; locale: string }) {
  const n = typeof amount === "string" ? Number(amount) : amount;
  const safe = Number.isFinite(n) ? n : 0;
  return (
    <span className="flex min-w-0 items-baseline justify-start gap-1">
      <CountUp value={safe} locale={locale} decimals={2} className="min-w-0 truncate" />
      <span className="shrink-0 text-[0.62em] font-medium text-muted">{locale === "ar" ? "ج.م" : "EGP"}</span>
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
  index,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "ok" | "warn" | "bad";
  index?: number;
}) {
  const ring =
    tone === "ok" ? "ring-accent/20" : tone === "warn" ? "ring-warn/25" : tone === "bad" ? "ring-danger/25" : "ring-line";
  return (
    <div
      className={`card card-lift stat stat-${tone} stagger-in ring-1 ${ring} px-3 py-2.5 sm:card-pad`}
      style={index === undefined ? undefined : ({ "--i": index } as React.CSSProperties)}
    >
      <div className="text-xs font-medium text-muted">{label}</div>
      {/* The value has to fit the card at 360 with a large amount, so the phone step is small
          and the text is allowed to shrink rather than run past the edge. */}
      <div className="mt-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-semibold tabular-nums leading-tight tracking-tight sm:mt-1.5 sm:text-2xl">
        {typeof value === "number" ? <CountUp value={value} locale="ar" /> : value}
      </div>
      {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="animate-fade-up rounded-xl border border-dashed border-line px-4 py-10 text-center">
      <span className="empty-icon" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 13l2-8h12l2 8 M4 13v6h16v-6 M4 13h5l1 2h4l1-2h5" />
        </svg>
      </span>
      <div className="text-sm text-muted">{text}</div>
      {action ? <div className="mt-3 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function LinkButton({ href, children, kind = "ghost" }: { href: string; children: ReactNode; kind?: "ghost" | "primary" }) {
  return (
    <Link href={href} className={kind === "primary" ? "btn-primary" : "btn-ghost"}>
      {children}
    </Link>
  );
}
