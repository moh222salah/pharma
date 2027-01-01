"use client";

import Link from "next/link";
import { TableCards } from "./TableCards";
import { usePathname, useRouter } from "next/navigation";
import { shopName, whatsappHref, type ShopIdentity } from "@/lib/shop-settings";
import { useEffect, useRef, useState } from "react";
import { t, type Dict } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Icon } from "./Icon";
import { SyncBadge } from "./SyncBadge";
import { BuildWatcher } from "./BuildWatcher";
import { SyncEngine } from "./SyncEngine";
import { clearPrivatePages } from "@/lib/pwa";
import { BackupScheduler } from "./BackupScheduler";
import { ImpersonationBar } from "./ImpersonationBar";
import { ThemeToggle } from "./ThemeToggle";
import { GlobalSearch } from "./GlobalSearch";
import { ConnectionDot } from "./ConnectionDot";
import { NotificationBell } from "./NotificationBell";
import { ToastHost } from "./ToastHost";
import { UnsentSheet } from "./UnsentSheet";
import { IphoneMark } from "./IphoneMark";
import { BranchSwitcher } from "./BranchSwitcher";
import { can } from "@/lib/rbac";
import { PageTransition } from "./PageTransition";
import { sectionForHref, viewPerm } from "@/lib/permissions";

type NavItem = { href: string; key: keyof Dict; icon: string; group: keyof Dict };

const NAV: NavItem[] = [
  { href: "today", key: "nav_today", icon: "today", group: "nav_group_sell" },
  { href: "pos", key: "nav_pos", icon: "pos", group: "nav_group_sell" },
  { href: "sales", key: "nav_sales", icon: "sales", group: "nav_group_sell" },
  { href: "returns", key: "nav_returns", icon: "returns", group: "nav_group_sell" },
  { href: "shifts", key: "nav_shifts", icon: "shifts", group: "nav_group_sell" },
  { href: "customers", key: "nav_customers", icon: "customers", group: "nav_group_sell" },
  { href: "tawasul", key: "nav_tawasul", icon: "messages", group: "nav_group_team" },
  { href: "products", key: "nav_products", icon: "products", group: "nav_group_stock" },
  { href: "stock", key: "nav_stock", icon: "stock", group: "nav_group_stock" },
  { href: "availability", key: "nav_availability", icon: "availability", group: "nav_group_stock" },
  { href: "stock/movements", key: "nav_movements", icon: "transfers", group: "nav_group_stock" },
  { href: "stock/expiry", key: "nav_expiry", icon: "shifts", group: "nav_group_stock" },
  { href: "controlled", key: "nav_controlled", icon: "shifts", group: "nav_group_stock" },
  { href: "reports/stock", key: "nav_reports_stock", icon: "stock", group: "nav_group_stock" },
  { href: "transfers", key: "nav_transfers", icon: "transfers", group: "nav_group_stock" },
  { href: "purchases", key: "nav_purchases", icon: "purchases", group: "nav_group_stock" },
  { href: "labels", key: "nav_labels", icon: "labels", group: "nav_group_stock" },
  { href: "reports", key: "nav_reports", icon: "reports", group: "nav_group_admin" },
  { href: "integrations", key: "nav_integrations", icon: "integrations", group: "nav_group_admin" },
  { href: "settings", key: "nav_settings", icon: "settings", group: "nav_group_admin" },
  { href: "print", key: "nav_print", icon: "print", group: "nav_group_admin" },
  { href: "users", key: "nav_users", icon: "users", group: "nav_group_admin" },
  { href: "audit", key: "nav_audit", icon: "audit", group: "nav_group_admin" },
];

const GROUPS: (keyof Dict)[] = ["nav_group_sell", "nav_group_team", "nav_group_stock", "nav_group_admin"];
/** The five screens a phone needs under the thumb, in reading order: from the right in Arabic, the left in English. */
const DOCK = ["today", "pos", "sales", "stock", "shifts"];

/** Below 390 the bar shows the branch's own name without the leading «فرع», which is the same
    real name the shop registered, only shorter. Nothing is invented and nothing is elided. */
function shortLabel(label: string) {
  return label.replace(/^فرع\s+/, "").trim() || label;
}

/** The shop's name as a logo: a tilting capsule, a lit wordmark and a glint that crosses it. */
function BrandMark() {
  return (
    <span className="brand-mark">
      <span aria-hidden className="brand-pill" />
      <span className="brand-word" data-text="Pharma">Pharma</span>
    </span>
  );
}

export function Shell({
  locale,
  user,
  branchLabel,
  branchCode,
  shop,
  shopFallback,
  actingAs,
  children,
}: {
  locale: Locale;
  /** Set while someone is signed in as this user: who he really is. */
  actingAs?: { actorName: string } | null;
  user: { name: string; role: string; email: string; perms?: string[]; role_name_ar?: string | null; role_name_en?: string | null };
  branchLabel: string;
  shop: ShopIdentity;
  /** A real branch of the shop, shown while the pharmacy has not stored its own name. */
  shopFallback: string;
  branchCode?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  // The branches window is an owner's and a manager's. A cashier or a pharmacist taps the shop's name
  // and nothing happens, because for them it is a name, not a control.
  const canSwitchBranches = can({ role: user.role, perms: user.perms ?? [] } as never, "branches.manage");
  const [open, setOpen] = useState(false);
  // The phone bar is a row of icons; the search opens under it, full width, when it is asked for.
  const [searchOpen, setSearchOpen] = useState(false);
  const [branches, setBranches] = useState(false);
  // The rail remembers how he left it: a collapsed menu is a preference, not a per-visit choice.
  const [rail, setRail] = useState(false);
  useEffect(() => { try { setRail(localStorage.getItem("pharma-rail") === "1"); } catch {} }, []);
  const toggleRail = () => setRail((v) => { const next = !v; try { localStorage.setItem("pharma-rail", next ? "1" : "0"); } catch {} return next; });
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
  // A screen shows in the navigation only when this person holds its view permission, so a
  // custom role sees exactly the screens its matrix grants and nothing else.
  // Fail closed: a link shows only when this person holds the view permission of a section the
  // matrix actually knows. A link with no section used to show to everybody, which is how a
  // cashier ended up with a settings link in the drawer.
  // The till reads the catalogue with products.read, so reading products is not the same thing as
  // being shown the screen that edits them. These four screens are the ones a counter role never
  // needs, so they ask for the permission that actually does the job.
  const MANAGE_ONLY: Record<string, string> = { products: "products.write", settings: "settings.manage" };
  // The counter roles read the catalogue to sell it, so the permissions alone would keep the
  // shelves' own screens in their drawer. These four are a manager's: the till and the counter
  // do not need to edit a product, print a shelf label, or run the print queue.
  const COUNTER = user.role === "cashier" || user.role === "pharmacist";
  const MANAGER_ONLY = new Set(["products", "labels", "print", "settings"]);
  const items = NAV.filter((n) => {
    const section = sectionForHref(n.href);
    if (!section) return false;
    if (user.role === "owner") return true;
    if (COUNTER && MANAGER_ONLY.has(n.href)) return false;
    const need = MANAGE_ONLY[n.href] ?? viewPerm(section.id);
    return (user.perms ?? []).includes(need);
  });

  async function signOut() {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    // With no connection the session is still alive on the server, so nothing is dropped:
    // clearing the stored cashier then would only strand the device.
    if (res?.ok) await clearPrivatePages();
    router.push(`/${locale}/login`);
  }

  const nav = (
    <nav className="space-y-4">
      {GROUPS.filter((group) => items.some((i) => i.group === group)).map((group) => (
        <div key={group}>
          <div className="side-group">{t(locale, group)}</div>
          <div className="space-y-0.5">
            {/* Settings is the last row of the menu: inside its own group, at the end, under the
                one label the group already printed. His order of 27-12, kept in both directions. */}
            {[...items.filter((i) => i.group === group && i.href !== "settings"),
              ...items.filter((i) => i.group === group && i.href === "settings")].map((item) => {
              const href = `/${locale}/${item.href}`;
              const active = pathname === href || pathname.startsWith(href + "/");
              return (
                <Link
                  key={item.href}
                  href={href}
                  onClick={() => setOpen(false)}
                  data-group={group}
                  data-tip={t(locale, item.key)}
                  title={t(locale, item.key)}
                  className={`nav-link press-soft ${active ? "nav-link-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  data-testid={item.href === "settings" ? "nav-settings" : undefined}
                >
                  <span className="nav-icon"><Icon name={item.icon} className="h-[18px] w-[18px]" /></span>
                  <span className="nav-label">{t(locale, item.key)}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
      {/* Settings is the last row of the administration group in the navigation table itself, so
          it prints once, under one label, and the account card sits below the whole menu. */}
      <button type="button" data-testid="nav-install" className="pwa-reopen w-full rounded-xl px-3 py-2 text-start text-xs font-semibold opacity-75 hover:bg-surface-2"
              onClick={() => { setOpen(false); window.dispatchEvent(new Event("pharma:install")); }}>
        {locale === "ar" ? "تثبيت التطبيق" : "Install App"}
      </button>
    </nav>
  );

  // The dock is the system's own navigation and it shows on every screen, the cashier included: the
  // cashier keeps its cart on the floating button instead of a bar of its own.
  const showDock = true;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[max-content_minmax(0,1fr)]">
      <SyncEngine />
      {user.role === "owner" && !actingAs ? <BackupScheduler locale={locale} /> : null}
      <UnsentSheet locale={locale} />
      <BuildWatcher locale={locale} />
      {/* The bar sits above the shell, on every screen, for as long as the session is someone else's. */}
      {actingAs ? (
        <div className="md:col-span-2">
          <ImpersonationBar locale={locale} asName={user.name} asEmail={user.email} actorName={actingAs.actorName} />
        </div>
      ) : null}
      <aside className={`side hidden p-3 md:sticky md:top-0 md:flex md:h-screen md:flex-col ${rail ? "side-rail" : ""}`}>
        <div className="side-head flex items-center justify-between gap-2">
          <Brand locale={locale} compact name={shopName(shop, locale, shopFallback)} onBranches={() => setBranches(true)} />
          <button type="button" onClick={toggleRail} aria-expanded={!rail} data-testid="rail-toggle"
                  aria-label={t(locale, rail ? "menu_expand" : "menu_collapse")}
                  title={t(locale, rail ? "menu_expand" : "menu_collapse")}
                  className="side-chevron press-soft grid h-9 w-9 shrink-0 place-items-center rounded-full">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={rail ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
            </svg>
          </button>
        </div>
        <div className="side-scroll mt-5 min-h-0 flex-1 overflow-y-auto">{nav}</div>
        {/* The account card closes the menu: who is signed in, in what role, at which branch, and a
            small menu for the two things that used to be printed again as icons at the foot. */}
        <div className="side-foot mt-3 w-0 min-w-full" data-testid="account-card">
          <AccountCard locale={locale} name={user.name} role={locale === "ar" ? user.role_name_ar ?? user.role : user.role_name_en ?? user.role}
                       branch={branchLabel} other={other} pathname={pathname} onSignOut={signOut} onBranches={() => setBranches(true)} />
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        {/* Two headers, laid out separately rather than one bar that hides things at a
            breakpoint: the laptop bar carries brand, search, connection, theme, language,
            notifications and sign out; the phone bar carries menu, search, connection, theme,
            language and sign out, and notifications live in the sheet. */}
        <header
          ref={headerRef}
          className="app-header app-header-x sticky top-0 z-20 hidden items-center gap-3 border-b border-line bg-surface/80 px-4 py-2.5 backdrop-blur-xl md:grid md:grid-cols-[auto_minmax(0,1fr)_auto] xl:px-6"
        >
          <div className="flex min-w-0 items-center gap-3">
            {/* One mark, one button, and no second cart: the cart is the corner control's alone. */}
            <button type="button" onClick={() => setBranches(true)} data-testid="header-brand-desktop" dir="ltr"
                    className="press-soft flex min-h-[44px] items-center gap-1.5 rounded-lg px-1 py-1 hover:bg-surface-2">
              <BrandMark />
              {shopName(shop, locale, shopFallback).trim().toLowerCase() === "pharma" ? null : (
                <span className="max-w-[220px] truncate text-[13.5px] font-bold text-ink" data-testid="header-shop-name">
                  {shopName(shop, locale, shopFallback)}
                </span>
              )}
            </button>
          </div>
          <div className="w-full"><GlobalSearch locale={locale} /></div>
          <div className="flex shrink-0 items-center gap-1">
            <ConnectionDot locale={locale} />
            <ThemeToggle labels={{ light: t(locale, "theme_light"), dark: t(locale, "theme_dark") }} />
            <Link href={pathname.replace(`/${locale}`, `/${other}`)} className="btn-ghost btn-sm min-w-11" aria-label={other === "ar" ? "العربية" : "English"} data-testid="header-language">
              <span className="text-xs font-semibold">{other === "ar" ? "AR" : "EN"}</span>
            </Link>
            {/* His order of 27-12: the laptop bar carries no hamburger at all, and the sign-out sits
                in the slot the hamburger used to hold. */}
            <button onClick={signOut} className="btn-ghost btn-sm grid h-11 w-11 shrink-0 place-items-center rounded-full"
                    aria-label={t(locale, "sign_out")} data-testid="header-signout">
              <Icon name="signout" />
            </button>
          </div>
        </header>

        {/* One row, every width. On a phone: menu, the search taking the free space, the bell and
            the account. The shop's name and sign out live in the side menu, where a thumb can
            reach them without crowding the bar. */}
        {/* One row at every width, in his order: the shop's name (which opens the side menu), the
            search taking the free space, the live connection, the bell and sign out. */}
        <header className="app-header app-header-x sticky top-0 z-30 flex items-center gap-0 border-b border-line bg-surface/85 px-1 py-[3px] backdrop-blur-xl md:hidden">
          {/* The product mark, not a sentence: the Latin brand with the branch's stored code after
              it. Tapping the group opens the branch picker, the same window the old name opened. */}
          {/* His order, 26-12 19:47: the shop's name opens the branches window, at every width. The
              mark carries the name alone — the branch reads in the hero two rows below — and the
              target stays at 44. */}
          {canSwitchBranches ? (
            <button type="button" onClick={() => setBranches(true)} data-testid="header-brand" dir="ltr"
                    className="press-soft flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-1 active:scale-95">
              <BrandMark />
              <span className="inline-block max-w-[38vw] truncate align-middle text-[12.5px] font-bold text-ink sm:max-w-[220px]" data-testid="header-shop-name">
                {shopName(shop, locale, shopFallback)}
              </span>
            </button>
          ) : (
            <div data-testid="header-brand" dir="ltr"
                 className="flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap px-1.5 py-1">
              <BrandMark />
            </div>
          )}
          {/* His order of 27-12: the name comes back as the wordmark it was - mark, word, badge -
              with its own margin from the edge, and the search keeps the room it needs. */}
          <span className="phone-mark shrink-0" data-testid="header-shop-name-phone" dir="ltr">
            <BrandMark />
            {branchCode ? <span className="brand-branch">{branchCode}</span> : null}
          </span>
          <span className="flex-1" />
          {/* His order of 27-12: the phone bar is four things in a row - the wordmark, the search as
              a circular icon, the language, and the menu. The field itself opens underneath. */}
          <button type="button" onClick={() => setSearchOpen((v) => !v)} aria-expanded={searchOpen}
                  aria-label={t(locale, "header_search_placeholder")} data-testid="header-search-toggle"
                  className={`phone-icon is-primary ${searchOpen ? "is-on" : ""}`}>
            <span className="phone-disc" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            </span>
          </button>
          <Link href={pathname.replace(`/${locale}`, `/${other}`)} aria-label={other === "ar" ? "العربية" : "English"}
                data-testid="header-language" className="phone-icon">
            <span className="phone-disc" aria-hidden><span className="text-[12px] font-extrabold leading-none">{other === "ar" ? "AR" : "EN"}</span></span>
          </Link>
          <button className="phone-icon" onClick={() => setOpen((v) => !v)} aria-label="menu" data-testid="header-menu">
            <span className="phone-disc" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </span>
          </button>
        </header>
        {searchOpen ? (
          <div className="flex items-center gap-2 border-b border-line bg-surface/95 px-2 py-2 backdrop-blur md:hidden" data-testid="phone-search-row">
            <div className="min-w-0 flex-1"><GlobalSearch locale={locale} /></div>
            <ConnectionDot locale={locale} />
            <button type="button" onClick={() => setSearchOpen(false)} aria-label={t(locale, "close")}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-surface-2" data-testid="phone-search-close">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
        ) : null}
        <SyncBadge locale={locale} refusedOnly />
        {open ? (
          <div className="md:hidden">
            <button className="drawer-backdrop" aria-label={t(locale, "close")} onClick={() => setOpen(false)} />
            <div className="side drawer-panel flex flex-col" role="dialog" aria-modal="true">
              <div className="mb-3 flex shrink-0 items-center justify-between">
                <div className="min-w-0">
                  {/* The name alone: the brand's own crescent stood here and read as a second theme
                      control next to the one in the action row, so the head carries the word only. */}
                  <div className="px-1 text-[15px] font-bold leading-tight text-ink" data-testid="drawer-title">{shopName(shop, locale, shopFallback)}</div>
                  <div className="truncate px-1 text-[11px] font-medium text-muted" data-testid="drawer-branch">{branchLabel} · {user.name}</div>
                </div>
                <button className="side-chevron press-soft grid h-11 w-11 place-items-center rounded-full" onClick={() => setOpen(false)}
                        aria-label={t(locale, "close")} data-testid="drawer-chevron">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              </div>
              {/* The sync state reads in the head, beside the shop's name: it is the menu's own
                  status, and it must never sit under the account card or be cut by the screen. */}
              <div className="mb-3 flex shrink-0 items-center justify-between gap-2 px-1" data-testid="drawer-sync">
                <SyncBadge locale={locale} />
              </div>
              {/* The destinations scroll; the account block sits on the floor of the sheet,
                  where a thumb reaches it without hunting through a long list. */}
              <div className="scroll-y min-h-0 flex-1 overflow-y-auto">{nav}</div>
              <div className="mt-3 shrink-0 border-t border-line pt-3">
                {/* His order: the three actions a thumb wants - the theme, the bell and the way out -
                    in one row directly above the current user's card. */}
                <div className="mb-2 flex items-center justify-between gap-1" data-testid="drawer-actions">
                  <ThemeToggle labels={{ light: t(locale, "theme_light"), dark: t(locale, "theme_dark") }} />
                  <NotificationBell locale={locale} compact />
                  <button type="button" onClick={signOut} aria-label={t(locale, "sign_out")} data-testid="drawer-signout"
                          className="grid h-11 w-11 place-items-center rounded-xl text-ink transition-colors hover:bg-surface-2 active:scale-95">
                    <Icon name="signout" />
                  </button>
                </div>
                <AccountCard locale={locale} name={user.name} role={locale === "ar" ? user.role_name_ar ?? user.role : user.role_name_en ?? user.role}
                             branch={branchLabel} other={other} pathname={pathname} onSignOut={signOut} onBranches={() => setBranches(true)} />
              </div>
            </div>
          </div>
        ) : null}
        <main className={`flex-1 px-4 py-3 md:px-6 md:py-6 xl:px-8 xl:py-7 ${showDock ? "pb-40 md:pb-32" : ""}`}>
          {/* A demo account must never be mistaken for the till: the line says what this session
              can do, and the server refuses every write behind it. */}
          {user.role === "viewer" ? (
            <div className="viewer-strip" data-testid="viewer-strip" role="status">
              <svg viewBox="0 0 24 24" aria-hidden><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
              <span>
                {locale === "ar"
                  ? "وضع المشاهدة: النظام كامل للعرض فقط — لا بيع ولا تعديل ولا حفظ، وأي محاولة كتابة يرفضها السيرفر."
                  : "Viewer mode: the whole system, read-only - no sale, no edit, no saving. Every write is refused by the server."}
              </span>
            </div>
          ) : null}
          <PageTransition>{children}</PageTransition>
        </main>
        {showDock ? (
          <div className="bottom-lane no-print md:hidden">
          <div className="dock">
            {DOCK.flatMap((key) => items.filter((i) => i.href === key)).map((item) => {
              const href = `/${locale}/${item.href}`;
              return (
                <Link key={item.href} href={href} onClick={() => setOpen(false)}
                      className={`dock-item ${pathname.startsWith(href) ? "dock-active" : ""}`}>
                  <Icon name={item.icon} className="h-5 w-5" />
                  <span>{t(locale, item.key)}</span>
                </Link>
              );
            })}
            {/* تواصل has its own seat in the bar rather than floating above the page. His order of
                01:57: on a phone it must never sit on a card, and a bar seat covers nothing. */}
            <Link href={`/${locale}/tawasul`} onClick={() => setOpen(false)}
                  className={`dock-item ${pathname.startsWith("/" + locale + "/tawasul") ? "dock-active" : ""}`}
                  data-testid="dock-tawasul-bar">
              <Icon name="messages" className="h-5 w-5" />
              <span>{t(locale, "nav_tawasul")}</span>
            </Link>
            {/* The cart's slot on a phone. The till fills it, because only the till knows what is
                in the basket; on every other screen it stays empty and the grid closes over it. */}
            <div id="dock-cart-slot" className="dock-cart-slot" />
          </div>
          </div>
        ) : null}
        {/* The floating entry is gone from the phone: it overlapped the cards it floated over, and
            the bar now carries تواصل itself. It stays on the laptop, where nothing sits under it. */}
        {showDock ? null : <TawasulFab locale={locale} hidden={open || branches || searchOpen || pathname.includes("/tawasul")} />}
        <TableCards />
        <ToastHost />
        {branches && canSwitchBranches ? <BranchSwitcher locale={locale} onClose={() => setBranches(false)} /> : null}
      </div>
    </div>
  );
}

function Brand({ locale, compact = false, onBranches, name }: { locale: Locale; compact?: boolean; onBranches?: () => void; name?: string }) {
  const mark = (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink shadow-sm">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a6.9 6.9 0 0 0 10.7 10.7Z" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
  const brandLine = (
    <Link href={`/${locale}/today`} aria-label={t(locale, "app")}
          className={`flex min-h-[44px] min-w-0 items-center ${compact ? "min-w-11 px-1" : ""}`}>
      <span className={`block truncate font-semibold leading-tight ${compact ? "text-[13px] tracking-tight" : "text-sm"}`}>{name?.trim() || t(locale, "app")}</span>
    </Link>
  );
  if (!onBranches) return brandLine;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <button type="button" onClick={onBranches} className="press grid h-11 w-11 shrink-0 place-items-center" aria-label={t(locale, "branches_title")} data-testid="brand-branches">
        {mark}
      </button>
      {brandLine}
    </div>
  );
}

/** The shop's WhatsApp line as a bar tile. It is here whether or not a number is stored: with a
    number it opens that chat on the pharmacy's own line, without one it says so and points at the
    place the number is entered. It is never hidden and it never invents a number. */
function WhatsAppGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.6A8.4 8.4 0 1 1 20.5 11.6Z" />
      <path d="M9 9.2c0 2.7 2.4 5.1 5.1 5.1l.9-1.3-1.8-.9-.7.7a4 4 0 0 1-1.9-1.9l.7-.7-.9-1.8-1.4.8Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function whatsappMessage(locale: Locale, branchLabel: string) {
  return locale === "ar"
    ? `مرحبًا، بخصوص ${branchLabel}: أريد الاستفسار عن صنف.`
    : `Hello, about ${branchLabel}: I would like to ask about an item.`;
}

/**
 * His order of 03:46: the floating button is تواصل itself - the same handset mark as the module,
 * the same ink in both themes, one implementation for every screen and every width. It steps out
 * of the way whenever anything is layered over the page, so nothing floats over a scrim, and it
 * keeps its own space above the phone's dock and above the till's cart bar.
 */
function TawasulFab({ locale, hidden }: { locale: Locale; hidden: boolean }) {
  const [overlay, setOverlay] = useState(false);
  useEffect(() => {
    const onOverlay = (e: Event) => setOverlay((e as CustomEvent<boolean>).detail === true);
    window.addEventListener("pharma:overlay", onOverlay);
    return () => window.removeEventListener("pharma:overlay", onOverlay);
  }, []);
  return (
    <Link href={`/${locale}/tawasul`} data-testid="dock-tawasul"
          className={`tw-fab no-print${hidden || overlay ? " tw-fab-hidden" : ""}`}
          aria-label={t(locale, "nav_tawasul")} title={t(locale, "nav_tawasul")}>
      <IphoneMark size={88} />
    </Link>
  );
}

/** The same tile in the laptop's side foot, so the shop's line is reachable at every width. */
function WhatsAppButton({ locale, shop, branchLabel }: { locale: Locale; shop: ShopIdentity; branchLabel: string }) {
  const href = whatsappHref(shop.whatsapp, whatsappMessage(locale, branchLabel));
  if (href) {
    return (
      <a className="btn-ghost btn-sm min-w-11" href={href} target="_blank" rel="noopener noreferrer"
         aria-label={t(locale, "whatsapp_open")} title={t(locale, "whatsapp")} data-testid="side-whatsapp">
        <WhatsAppGlyph />
      </a>
    );
  }
  return (
    <Link className="btn-ghost btn-sm min-w-11" href={`/${locale}/settings`}
          aria-label={t(locale, "whatsapp_need_number")} title={t(locale, "whatsapp_need_number")} data-testid="side-whatsapp">
      <WhatsAppGlyph />
    </Link>
  );
}

/** The signed-in person, as a card rather than two loose icons: name, role, branch, and a small
    menu holding the two actions that used to be printed again at the foot of the menu (the other
    language, and signing out). Nothing is lost and nothing appears twice. */
function AccountCard({ locale, name, role, branch, other, pathname, onSignOut, onBranches }: {
  locale: Locale; name: string; role: string; branch: string; other: string; pathname: string;
  onSignOut: () => void; onBranches: () => void;
}) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="relative">
      <div className="side-card flex w-0 min-w-full items-start gap-2 text-start" data-testid="account-card-body">
        <button type="button" onClick={onBranches} className="min-w-0 flex-1 text-start" aria-label={t(locale, "branches_title")}>
          <div className="truncate text-[13px] font-bold text-ink">{name}</div>
          <div className="mt-0.5 truncate text-[11px] text-muted">{role}</div>
          <div className="truncate text-[11px] text-muted">{branch}</div>
        </button>
        <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label={locale === "ar" ? "خيارات الحساب" : "Account options"}
                data-testid="account-menu" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
        </button>
      </div>
      {menu ? (
        <div className="absolute inset-x-0 bottom-full z-30 mb-1 rounded-xl border border-line bg-surface p-1 shadow-pop" role="menu" data-testid="account-menu-panel">
          <Link href={pathname.replace(`/${locale}`, `/${other}`)} className="flex min-h-11 items-center rounded-lg px-3 text-[12.5px] font-semibold hover:bg-surface-2">
            {other === "ar" ? "العربية" : "English"}
          </Link>
          <button type="button" onClick={onSignOut} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-[12.5px] font-semibold text-danger hover:bg-surface-2" data-testid="account-signout">
            <Icon name="signout" className="h-4 w-4" />{t(locale, "sign_out")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
