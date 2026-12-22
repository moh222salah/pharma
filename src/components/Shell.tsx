"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { t, type Dict } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Icon } from "./Icon";
import { SyncBadge } from "./SyncBadge";

type NavItem = { href: string; key: keyof Dict; icon: string; roles: string[] };

const NAV: NavItem[] = [
  { href: "today", key: "nav_today", icon: "today", roles: ["owner", "manager", "cashier"] },
  { href: "pos", key: "nav_pos", icon: "pos", roles: ["owner", "manager", "cashier"] },
  { href: "sales", key: "nav_sales", icon: "sales", roles: ["owner", "manager", "cashier"] },
  { href: "returns", key: "nav_returns", icon: "returns", roles: ["owner", "manager"] },
  { href: "products", key: "nav_products", icon: "products", roles: ["owner", "manager", "cashier"] },
  { href: "catalog", key: "nav_catalog", icon: "catalog", roles: ["owner", "manager"] },
  { href: "stock", key: "nav_stock", icon: "stock", roles: ["owner", "manager", "cashier"] },
  { href: "shifts", key: "nav_shifts", icon: "shifts", roles: ["owner", "manager", "cashier"] },
  { href: "transfers", key: "nav_transfers", icon: "transfers", roles: ["owner", "manager"] },
  { href: "purchases", key: "nav_purchases", icon: "purchases", roles: ["owner", "manager"] },
  { href: "reports", key: "nav_reports", icon: "reports", roles: ["owner", "manager"] },
  { href: "print", key: "nav_print", icon: "print", roles: ["owner", "manager", "cashier"] },
  { href: "users", key: "nav_users", icon: "users", roles: ["owner"] },
  { href: "audit", key: "nav_audit", icon: "audit", roles: ["owner", "manager"] },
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
  const [dark, setDark] = useState(false);
  const other = locale === "ar" ? "en" : "ar";
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const primaryItems = items.filter((n) => ["today", "pos", "sales", "stock"].includes(n.href));

  useEffect(() => {
    const saved = window.localStorage.getItem("pharma-theme");
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    const enabled = saved ? saved === "dark" : prefersDark;
    setDark(enabled);
    document.documentElement.classList.toggle("dark", enabled);
  }, []);

  function toggleTheme() {
    setDark((current) => {
      const next = !current;
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem("pharma-theme", next ? "dark" : "light");
      return next;
    });
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push(`/${locale}/login`);
  }

  const nav = (
    <nav aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"} className="space-y-1">
      {items.map((item) => {
        const href = `/${locale}/${item.href}`;
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={item.href}
            href={href}
            onClick={() => setOpen(false)}
            className={`nav-link ${active ? "nav-link-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${active ? "bg-white/70" : "bg-white/[.06]"}`}>
              <Icon name={item.icon} className="h-[17px] w-[17px]" />
            </span>
            <span className="min-w-0 flex-1 truncate">{t(locale, item.key)}</span>
            {active ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="app-shell min-h-screen lg:grid lg:grid-cols-[276px_minmax(0,1fr)]" dir={locale === "ar" ? "rtl" : "ltr"}>
      <aside className="app-sidebar no-print sticky top-0 hidden h-screen flex-col p-4 lg:flex">
        <Brand locale={locale} />
        <div className="mt-8 flex items-center justify-between px-2">
          <span className="text-[10px] font-bold uppercase tracking-[.18em] text-white/45">{locale === "ar" ? "مركز إدارة الصيدلية" : "PHARMACY COMMAND CENTER"}</span>
          <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-200 shadow-[0_4px_16px_-10px_rgba(52,211,153,.8)]">
            <span className="me-1.5 inline-block h-1.5 w-1.5 animate-soft-pulse rounded-full bg-emerald-300" />
            {locale === "ar" ? "نشط" : "ACTIVE"}
          </span>
        </div>
        <div className="sidebar-scroll mt-4 min-h-0 flex-1 overflow-y-auto pe-1">{nav}</div>
        <div className="mt-4 rounded-2xl border border-white/10 bg-gradient-to-br from-white/[.09] to-white/[.035] p-3.5 shadow-[0_18px_35px_-30px_rgba(0,0,0,.8)]">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-xs font-bold text-white">{user.name.trim().slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-white">{user.name}</span>
              <span className="mt-0.5 block truncate text-[10px] text-white/45">{t(locale, `role_${user.role}` as keyof Dict)}</span>
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-white/55">
            <Icon name="branch" className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{branchLabel}</span>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Link href={pathname.replace(`/${locale}`, `/${other}`)} className="flex min-h-10 flex-1 items-center justify-center rounded-xl border border-white/10 bg-white/[.06] text-xs font-semibold text-white/75 transition hover:bg-white/10">
            {other === "ar" ? "العربية" : "English"}
          </Link>
          <button onClick={toggleTheme} className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[.06] text-white/75 transition hover:bg-white/10" aria-label={dark ? "Light mode" : "Dark mode"} title={dark ? "Light mode" : "Dark mode"}>
            <Icon name={dark ? "sun" : "moon"} />
          </button>
          <button onClick={signOut} className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[.06] text-white/75 transition hover:bg-white/10" aria-label={t(locale, "sign_out")} title={t(locale, "sign_out")}>
            <Icon name="signout" />
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="topbar no-print sticky top-0 z-30 flex min-h-[72px] items-center justify-between gap-3 px-4 py-3 sm:px-6 xl:px-9">
          <div className="flex min-w-0 items-center gap-3">
            <button className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen((v) => !v)} aria-label={locale === "ar" ? "فتح القائمة" : "Open menu"} aria-expanded={open}>
              <Icon name={open ? "close" : "menu"} />
            </button>
            <div className="lg:hidden"><Brand locale={locale} compact /></div>
            <div className="hidden min-w-0 lg:block">
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--muted)" }}>
                <Icon name="branch" className="h-4 w-4" />
                <span className="truncate">{branchLabel}</span>
              </div>
              <div className="mt-1 text-[11px]" style={{ color: "var(--muted)" }}>{locale === "ar" ? "إدارة الصيدلية بوضوح وتحكم" : "Your pharmacy, clearly in control"}</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden sm:block"><SyncBadge locale={locale} /></div>
            <button onClick={toggleTheme} className="btn-ghost btn-sm !w-10 !px-0" aria-label={dark ? "Light mode" : "Dark mode"} title={dark ? "Light mode" : "Dark mode"}>
              <Icon name={dark ? "sun" : "moon"} />
            </button>
            <Link href={pathname.replace(`/${locale}`, `/${other}`)} className="btn-ghost btn-sm !px-3" aria-label={other === "ar" ? "العربية" : "English"}>
              <span className="text-xs font-bold">{other === "ar" ? "ع" : "EN"}</span>
            </Link>
            <div className="hidden h-9 w-px sm:block" style={{ background: "var(--line-strong)" }} />
            <div className="hidden min-w-0 sm:block">
              <div className="max-w-36 truncate text-xs font-bold">{user.name}</div>
              <div className="mt-0.5 text-[10px]" style={{ color: "var(--muted)" }}>{t(locale, `role_${user.role}` as keyof Dict)}</div>
            </div>
            <button onClick={signOut} className="btn-ghost btn-sm !w-10 !px-0 sm:hidden" aria-label={t(locale, "sign_out")}>
              <Icon name="signout" />
            </button>
          </div>
        </header>

        {open ? (
          <div className="no-print border-b p-3 shadow-lg lg:hidden" style={{ background: "var(--surface-solid)", borderColor: "var(--line)" }}>
            <div className="mb-3 flex items-center justify-between px-2">
              <span className="text-xs font-bold" style={{ color: "var(--muted)" }}>{locale === "ar" ? "القائمة الرئيسية" : "MAIN MENU"}</span>
              <span className="text-[11px]" style={{ color: "var(--muted)" }}>{branchLabel}</span>
            </div>
            {nav}
            <div className="mt-3 flex gap-2">
              <button onClick={signOut} className="btn-ghost btn-sm flex-1">{t(locale, "sign_out")}</button>
            </div>
          </div>
        ) : null}

        <main className="page-enter flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-8 xl:px-10">{children}</main>
        <footer className="hidden items-center justify-between px-8 pb-5 text-[10px] lg:flex" style={{ color: "var(--muted)" }}>
          <span>PHARMA · {locale === "ar" ? "منصة تشغيل الصيدليات" : "PHARMACY OPERATIONS PLATFORM"}</span>
          <span>{locale === "ar" ? "تشغيل موثوق • بياناتك تحت سيطرتك" : "Reliable operations • Your data stays in control"}</span>
        </footer>
      </div>

      <nav className="mobile-nav no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 gap-1 px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 lg:hidden" aria-label={locale === "ar" ? "تنقل سريع" : "Quick navigation"}>
        {primaryItems.map((item) => {
          const href = `/${locale}/${item.href}`;
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link key={item.href} href={href} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition" style={{ color: active ? "var(--brand-strong)" : "var(--muted)", background: active ? "var(--brand-soft)" : "transparent" }}>
              <Icon name={item.icon} className="h-[18px] w-[18px]" />
              <span>{t(locale, item.key)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Brand({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  return (
    <Link href={`/${locale}/today`} className="flex items-center gap-3 px-1">
      <span className="brand-mark grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M12 4v16M4 12h16" />
          <circle cx="12" cy="12" r="9" strokeOpacity=".38" />
        </svg>
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[15px] font-extrabold tracking-tight text-white">{t(locale, "app")}</span>
        {!compact ? <span className="mt-1 block truncate text-[10px] font-medium text-white/45">{t(locale, "app_tag")}</span> : null}
      </span>
    </Link>
  );
}
