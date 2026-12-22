import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { PageIcon } from "./PageIcon";
import { CountUp } from "./Motion";

export function PageHeader({
  title,
  subtitle,
  actions,
  variant = "hero",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** "plain" is for a working screen: the title stays, the banner does not eat the shelf. */
  variant?: "hero" | "plain";
}) {
  if (variant === "plain") {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="h1">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-end gap-2">{actions}</div> : null}
      </div>
    );
  }
  return (
    <div className="hero mb-5 flex flex-wrap items-center justify-between gap-3">
      <HeroArt />
      <div className="relative flex min-w-0 items-center gap-3">
        <PageIcon />
        <div className="min-w-0">
          <h1 className="h1">{title}</h1>
          {subtitle ? <p className="hero-sub mt-0.5 text-sm">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="hero-actions relative flex flex-wrap items-end gap-2">{actions}</div> : null}
    </div>
  );
}

/** Capsules and crosses drifting behind a page title. */
export function HeroArt() {
  return (
    <svg aria-hidden className="hero-art" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice">
      <g className="drift-a" opacity=".22"><rect x="40" y="18" width="58" height="24" rx="12" fill="#fff" transform="rotate(-28 69 30)" /><circle cx="250" cy="86" r="17" fill="none" stroke="#fff" strokeWidth="7" /></g>
      <g className="drift-b" opacity=".16" fill="#fff"><path d="M150 62h12V50h14v12h12v14h-12v12h-14V76h-12z" /><circle cx="292" cy="24" r="11" /><rect x="6" y="84" width="46" height="18" rx="9" transform="rotate(18 29 93)" /></g>
    </svg>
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
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "ok" | "warn" | "bad";
  index?: number;
  icon?: string;
}) {
  const ring =
    tone === "ok" ? "ring-accent/20" : tone === "warn" ? "ring-warn/25" : tone === "bad" ? "ring-danger/25" : "ring-line";
  return (
    <div
      className={`card card-lift stat stat-${tone} stagger-in ring-1 ${ring} flex h-full flex-col justify-center px-3 py-2.5 sm:card-pad`}
      style={index === undefined ? undefined : ({ "--i": index } as React.CSSProperties)}
    >
      {icon ? <span className={`stat-icon hue-${icon}`} aria-hidden><Icon name={icon} className="h-5 w-5" /></span> : null}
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
