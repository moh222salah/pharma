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
    tone === "ok" ? "ring-teal-500/15" : tone === "warn" ? "ring-amber-500/20" : tone === "bad" ? "ring-red-500/20" : "ring-black/5";
  return (
    <div className={`card card-pad ring-1 ${ring}`}>
      <div className="text-xs font-medium text-ink/50">{label}</div>
      <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint ? <div className="mt-1 text-xs text-ink/45">{hint}</div> : null}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed border-black/10 px-4 py-8 text-center text-sm text-ink/45">{text}</div>;
}

export function LinkButton({ href, children, kind = "ghost" }: { href: string; children: ReactNode; kind?: "ghost" | "primary" }) {
  return (
    <Link href={href} className={kind === "primary" ? "btn-primary" : "btn-ghost"}>
      {children}
    </Link>
  );
}
