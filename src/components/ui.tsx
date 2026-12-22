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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-2">
          <span className="h-1 w-7 rounded-full" style={{ background: "var(--brand)" }} />
          <span className="text-[10px] font-extrabold uppercase tracking-[.16em]" style={{ color: "var(--muted)" }}>PHARMA WORKSPACE</span>
        </div>
        <h1 className="h1">{title}</h1>
        {subtitle ? <p className="muted mt-1.5 max-w-2xl leading-6">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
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
  const accent = tone === "ok" ? "#0b9b79" : tone === "warn" ? "#c28a28" : tone === "bad" ? "#d14f62" : "var(--brand)";
  return (
    <div className="card card-pad stat-card">
      <div className="relative z-[1] flex items-center justify-between gap-2">
        <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>{label}</div>
        <span className="h-2 w-2 rounded-full" style={{ background: accent, boxShadow: `0 0 0 4px color-mix(in srgb, ${accent} 13%, transparent)` }} />
      </div>
      <div className="relative z-[1] mt-3 text-[1.75rem] font-extrabold tabular-nums tracking-tight sm:text-3xl" style={{ color: "var(--ink)" }}>{value}</div>
      {hint ? <div className="relative z-[1] mt-1.5 text-[11px] font-medium" style={{ color: "var(--muted)" }}>{hint}</div> : null}
      <div className="relative z-[1] mt-4 h-1 overflow-hidden rounded-full" style={{ background: "var(--surface-soft)" }}>
        <div className="h-full w-1/3 rounded-full" style={{ background: accent, opacity: .75 }} />
      </div>
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed px-4 py-10 text-center" style={{ borderColor: "var(--line-strong)", color: "var(--muted)", background: "var(--surface-soft)" }}>
      <span className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-xl" style={{ color: "var(--brand)", background: "var(--brand-soft)" }}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" /><circle cx="18" cy="16" r="3" /></svg>
      </span>
      <p className="text-sm font-medium">{text}</p>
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
