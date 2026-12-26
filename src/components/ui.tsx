import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { PageIcon } from "./PageIcon";
import { CountUp } from "./Motion";

export function PageHeader({
  title,
  subtitle,
  actions,
  metrics,
  variant = "hero",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** The page's own figures, drawn on the band. Nothing here is invented: a page passes only what
      it already holds, and a page with nothing to say passes none. */
  metrics?: { label: string; value: ReactNode }[];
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
    <section className="hero-band mb-4" data-hero>
      {/* Two slow lights behind a hairline grid: the band moves without ever moving the page. */}
      <span aria-hidden className="hero-glow hero-glow-a" />
      <span aria-hidden className="hero-glow hero-glow-b" />
      <span aria-hidden className="hero-grid" />
      <div className="hero-row">
        <div className="hero-lead">
          <span className="hero-mark" aria-hidden>
            <PageIcon />
          </span>
          <div className="min-w-0">
            <h1 className="hero-title">{title}</h1>
            {subtitle ? <p className="hero-sub">{subtitle}</p> : null}
          </div>
        </div>
        {metrics && metrics.length ? (
          <ul className="hero-metrics">
            {metrics.map((m, i) => (
              <li key={m.label} className="hero-metric" style={{ "--i": i } as React.CSSProperties}>
                <span className="hero-metric-label">{m.label}</span>
                <span className="hero-metric-value">{m.value}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {actions ? <div className="hero-actions relative flex flex-wrap items-end gap-2">{actions}</div> : null}
      </div>
    </section>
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
    <span className="flex min-w-0 flex-nowrap items-baseline justify-start gap-1 whitespace-nowrap">
      <CountUp value={safe} locale={locale} decimals={2} className="min-w-0" />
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
      className={`card card-lift stat stat-${tone} stagger-in ring-1 ${ring} flex h-full flex-col justify-center px-2 py-2 sm:card-pad`}
      style={index === undefined ? undefined : ({ "--i": index } as React.CSSProperties)}
    >
      {icon ? <span className={`stat-icon hue-${icon} max-sm:!mb-1 max-sm:!h-6 max-sm:!w-6`} aria-hidden><Icon name={icon} className="h-5 w-5 max-sm:h-3.5 max-sm:w-3.5" /></span> : null}
      <div className="text-[10px] font-medium leading-tight text-muted sm:text-xs">{label}</div>
      {/* The value has to fit the card at 360 with a large amount, so the phone step is small
          and the text is allowed to shrink rather than run past the edge. */}
      {/* Four across on a phone leaves ~80px a card, so the value stacks: the figure on one line,
          its currency beneath it. A money figure is never cut and never loses its unit. */}
      <div className="mt-1 min-w-0 whitespace-nowrap text-[11.5px] font-semibold tabular-nums leading-tight tracking-tight sm:mt-1.5 sm:text-2xl">
        {typeof value === "number" ? <CountUp value={value} locale="ar" /> : value}
      </div>
      {hint ? <div className="mt-1 hidden text-xs text-muted sm:block">{hint}</div> : null}
    </div>
  );
}

/** A money card leads with the figure: the number is the subject, the label is its caption, and
 *  the card carries a tinted gradient body so the row of them reads as one instrument, not as a
 *  second row of buttons. */
/** Seven numbers into a line inside a 100x26 box, with a little air top and bottom. */
function sparkPath(values: number[]) {
  const max = Math.max(1, ...values);
  const step = 100 / Math.max(1, values.length - 1);
  return values.map((v, i) => `${i ? "L" : "M"}${(i * step).toFixed(2)} ${(24 - (Math.max(0, v) / max) * 21).toFixed(2)}`).join(" ");
}

export function MoneyStat({
  label,
  amount,
  locale,
  share,
  shareLabel,
  tone = "accent",
  index,
  href,
  delta,
  series,
}: {
  label: string;
  amount: number | string;
  locale: string;
  share?: number;
  shareLabel?: string;
  tone?: "accent" | "teal" | "violet" | "green";
  index?: number;
  href?: string;
  /** The same figure at the same hour yesterday, already turned into words. */
  delta?: { text: string; dir: "up" | "down" | "flat"; label: string };
  /** The last seven days of this figure, oldest first: the card's own shape. */
  series?: number[];
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-muted">{label}</span>
        {share !== undefined ? (
          <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted" dir="ltr">
            {share}%
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 text-[15px] font-bold leading-none tracking-tight sm:text-[22px]" dir="ltr">
        <MoneyValue amount={amount} locale={locale} />
      </div>
      {delta ? (
        <div className="money-delta mt-1.5 flex items-baseline gap-1" data-dir={delta.dir}>
          <span aria-hidden className="text-[10px] leading-none">{delta.dir === "up" ? "▲" : delta.dir === "down" ? "▼" : "•"}</span>
          <span className="text-[11px] font-bold tabular-nums" dir="ltr">{delta.text}</span>
          <span className="whitespace-nowrap text-[10px] text-muted">{delta.label}</span>
        </div>
      ) : null}
      {series && series.length > 1 ? (
        /* The card's own week, drawn small: the shape the figure came from, not a decoration. */
        <svg viewBox="0 0 100 26" preserveAspectRatio="none" className="money-spark mt-1.5 h-6 w-full" aria-hidden>
          <path d={sparkPath(series)} fill="none" stroke="rgb(var(--card-accent))" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      ) : null}
      {shareLabel ? <div className="mt-1 text-[10px] text-muted">{shareLabel}</div> : null}
    </>
  );
  const cls = `money-card card card-lift tint-${tone} stagger-in flex h-full flex-col justify-between px-3 py-2.5 sm:px-4 sm:py-3.5`;
  const style = index === undefined ? undefined : ({ "--i": index } as React.CSSProperties);
  return href ? <a href={href} className={cls} style={style}>{body}</a> : <div className={cls} style={style}>{body}</div>;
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
