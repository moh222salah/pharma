"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { t, type Dict } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Icon } from "./Icon";
import { SyncBadge } from "./SyncBadge";
import { ThemeToggle } from "./ThemeToggle";
import { CommandSearch } from "./CommandSearch";
import { ToastHost } from "./ToastHost";
import { PageTransition } from "./PageTransition";

type NavItem = { href: string; key: keyof Dict; icon: string; roles: string[]; group: "sell" | "stock" | "admin" };

const NAV: NavItem[] = [
  { href: "today", key: "nav_today", icon: "today", roles: ["owner", "manager", "cashier"], group: "sell" },
  { href: "pos", key: "nav_pos", icon: "pos", roles: ["owner", "manager", "cashier"], group: "sell" },
  { href: "sales", key: "nav_sales", icon: "sales", roles: ["owner", "manager", "cashier"], group: "sell" },
  { href: "returns", key: "nav_returns", icon: "returns", roles: ["owner", "manager"], group: "sell" },
  { href: "products", key: "nav_products", icon: "products", roles: ["owner", "manager", "cashier"], group: "stock" },
  { href: "stock", key: "nav_stock", icon: "stock", roles: ["owner", "manager", "cashier"], group: "stock" },
  { href: "shifts", key: "nav_shifts", icon: "shifts", roles: ["owner", "manager", "cashier"], group: "admin" },
  { href: "availability", key: "nav_availability", icon: "stock", roles: ["owner", "manager", "cashier"], group: "stock" },
  { href: "transfers", key: "nav_transfers", icon: "returns", roles: ["owner", "manager"], group: "stock" },
  { href: "purchases", key: "nav_purchases", icon: "stock", roles: ["owner", "manager"], group: "stock" },
  { href: "reports", key: "nav_reports", icon: "reports", roles: ["owner", "manager"], group: "admin" },
  { href: "integrations", key: "nav_integrations", icon: "audit", roles: ["owner", "manager"], group: "admin" },
  { href: "print", key: "nav_print", icon: "print", roles: ["owner", "manager", "cashier"], group: "stock" },
  { href: "labels", key: "nav_labels", icon: "print", roles: ["owner", "manager", "cashier"], group: "stock" },
  { href: "customers", key: "nav_customers", icon: "users", roles: ["owner", "manager", "cashier"], group: "admin" },
  { href: "users", key: "nav_users", icon: "users", roles: ["owner"], group: "admin" },
  { href: "audit", key: "nav_audit", icon: "audit", roles: ["owner", "manager"], group: "admin" },
];

export function Shell({
  locale,
  user,
  branchLabel,
  children,
}: {
  locale: Locale;
  user: { name: string; role: string; email: string };
  branchLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  // The header earns its shadow only once something has scrolled under it.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        el.classList.toggle("is-scrolled", window.scrollY > 4);
        frame = 0;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // A drawer that is open should close on Escape and stop the page behind it from scrolling.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", onKey); };
  }, [open]);

  // Closing the drawer when the route changes keeps it from hanging over a new screen.
  useEffect(() => { setOpen(false); }, [pathname]);
  const other = locale === "ar" ? "en" : "ar";
  const items = NAV.filter((n) => n.roles.includes(user.role));

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push(`/${locale}/login`);
  }

  const nav = (
    <nav className="space-y-4">
      {(["sell", "stock", "admin"] as const).map((group) => (
        <div key={group}>
          <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted/80">
            {t(locale, (`nav_group_${group}`) as keyof Dict)}
          </div>
          <div className="space-y-1">
      {items.filter((i) => i.group === group).map((item) => {
        const href = `/${locale}/${item.href}`;
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={item.href}
            href={href}
            onClick={() => setOpen(false)}
            className={`nav-link press-soft ${active ? "nav-link-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={item.icon} className="h-[18px] w-[18px] opacity-70" />
            <span>{t(locale, item.key)}</span>
          </Link>
        );
      })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="hidden border-e border-line bg-surface-2 p-4 lg:block">
        <Brand locale={locale} />
        <div className="mt-6">{nav}</div>
        <div className="mt-6 rounded-xl bg-surface/60 p-3 text-xs text-muted">
          <div className="font-semibold text-ink">{branchLabel}</div>
          <div className="mt-0.5">{user.name} · {t(locale, `role_${user.role}` as keyof Dict)}</div>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Link href={pathname.replace(`/${locale}`, `/${other}`)} className="btn-ghost btn-sm flex-1">
            {other === "ar" ? "العربية" : "English"}
          </Link>
          <button onClick={signOut} className="btn-ghost btn-sm min-w-11" aria-label={t(locale, "sign_out")}>
            <Icon name="signout" />
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header ref={headerRef} className="app-header sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-line bg-bg/85 px-3 py-3 backdrop-blur sm:gap-3 sm:px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button className="btn-ghost btn-sm min-w-11 shrink-0 lg:hidden" onClick={() => setOpen((v) => !v)} aria-label="menu">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
            <div className="min-w-0 lg:hidden"><Brand locale={locale} compact /></div>
            <div className="hidden text-sm text-muted lg:block">{branchLabel}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }))}
                    className="btn-ghost btn-sm hidden gap-2 sm:inline-flex" aria-label={t(locale, "search_placeholder")}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <span className="kbd">Ctrl K</span>
            </button>
            <ThemeToggle labels={{ light: t(locale, "theme_light"), dark: t(locale, "theme_dark") }} />
            <SyncBadge locale={locale} />
            <button onClick={signOut} className="btn-ghost btn-sm min-w-11 lg:hidden" aria-label={t(locale, "sign_out")}>
              <Icon name="signout" />
            </button>
          </div>
        </header>
        {open ? (
          <div className="lg:hidden">
            <button className="drawer-backdrop" aria-label={t(locale, "close")} onClick={() => setOpen(false)} />
            <div className="drawer-panel scroll-y" role="dialog" aria-modal="true">
              <div className="mb-3 flex items-center justify-between">
                <Brand locale={locale} />
                <button className="btn-ghost btn-sm min-w-11" onClick={() => setOpen(false)} aria-label={t(locale, "close")}>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </div>
              {nav}
              <div className="mt-3 flex gap-2">
                <Link href={pathname.replace(`/${locale}`, `/${other}`)} className="btn-ghost btn-sm flex-1">
                  {other === "ar" ? "العربية" : "English"}
                </Link>
              </div>
            </div>
          </div>
        ) : null}
        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-7"><PageTransition>{children}</PageTransition></main>
        <CommandSearch locale={locale} items={items.map((i) => ({ href: i.href, key: i.key }))} />
        <ToastHost />
      </div>
    </div>
  );
}

function Brand({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  return (
    <Link href={`/${locale}/today`} className="flex min-h-[44px] items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accent-ink shadow-sm">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold">{t(locale, "app")}</span>
        {!compact ? <span className="block text-[11px] text-muted">{t(locale, "app_tag")}</span> : null}
      </span>
    </Link>
  );
}
