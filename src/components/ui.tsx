import Link from "next/link";
import type { ReactNode } from "react";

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
      <div>
        <h1 className="h1">{title}</h1>
        {subtitle ? <p className="muted mt-1">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "ok" | "warn" | "bad";
}) {
  const ring =
    tone === "ok" ? "ring-accent/20" : tone === "warn" ? "ring-warn/25" : tone === "bad" ? "ring-danger/25" : "ring-line";
  return (
    <div className={`card ring-1 ${ring} px-3 py-2.5 sm:card-pad`}>
      <div className="text-xs font-medium text-muted">{label}</div>
      {/* The value has to fit the card at 360 with a large amount, so the phone step is small
          and the text is allowed to shrink rather than run past the edge. */}
      <div className="mt-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-semibold tabular-nums leading-tight tracking-tight sm:mt-1.5 sm:text-2xl">{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="animate-fade-up rounded-xl border border-dashed border-line px-4 py-10 text-center">
      <svg viewBox="0 0 24 24" className="mx-auto mb-3 h-8 w-8 text-muted" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M4 7h16M4 12h10M4 17h7" />
      </svg>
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
