"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { t, type Locale } from "@/lib/i18n";
import { Icon } from "./Icon";

type Hit = { id: string; label: string; sub: string; href: string };
type Group = { key: string; href: string; items: Hit[] };

const GROUP_LABEL: Record<string, string> = {
  products: "products_title",
  customers: "customers_title",
  invoices: "sales_title",
  suppliers: "supplier",
  staff: "users_title",
  branches: "branch",
  purchases: "purchases_title",
  returns: "returns_title",
  transfers: "transfers_title",
  reports: "reports_title",
};

/** The system's own destinations, the first thing the panel offers before a letter is typed. */
const SECTIONS: { href: string; key: string; icon: string }[] = [
  { href: "/pos", key: "nav_pos", icon: "pos" },
  { href: "/sales", key: "nav_sales", icon: "sales" },
  { href: "/returns", key: "nav_returns", icon: "returns" },
  { href: "/shifts", key: "nav_shifts", icon: "shifts" },
  { href: "/customers", key: "nav_customers", icon: "customers" },
  { href: "/products", key: "nav_products", icon: "products" },
  { href: "/stock", key: "nav_stock", icon: "stock" },
  { href: "/availability", key: "nav_availability", icon: "availability" },
  { href: "/stock/movements", key: "nav_movements", icon: "transfers" },
  { href: "/purchases", key: "nav_purchases", icon: "purchases" },
  { href: "/transfers", key: "nav_transfers", icon: "transfers" },
  { href: "/reports", key: "nav_reports", icon: "reports" },
  { href: "/branches", key: "branches_title", icon: "branch" },
  { href: "/users", key: "nav_users", icon: "users" },
];

const REPORT_LABEL: Record<string, string> = {
  reports_title: "reports_title", sales_title: "sales_title", stock_title: "stock_title",
  shifts_title: "shifts_title", returns_title: "returns_title", purchases_title: "purchases_title",
  transfers_title: "transfers_title", availability_title: "availability_title", audit_title: "audit_title",
};

/**
 * One box for the whole system. It asks the server as the words are typed, waits a beat so
 * a fast typist sends one request and not ten, and shows what matched with the screen each
 * row belongs to. The keyboard never leaves it: arrows move, Enter opens, Escape closes.
 */
export function GlobalSearch({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sectionHits = SECTIONS.filter((sec) => !q.trim() || t(locale, sec.key as never).includes(q.trim()));
  const flat = [...sectionHits.map((sec) => ({ id: `sec-${sec.href}`, label: t(locale, sec.key as never), sub: "", href: sec.href })), ...groups.flatMap((g) => g.items)];

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
        window.setTimeout(() => inputRef.current?.focus(), 30);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onPop = () => setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    // One entry behind the sheet: the phone's back gesture closes it instead of leaving
    // the screen the person was reading.
    window.history.pushState({ search: true }, "");
    return () => {
      if (window.history.state && (window.history.state as any).search) window.history.back();
    };
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setGroups([]); setBusy(false); return; }
    setBusy(true);
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { cache: "no-store" });
        const data = await res.json();
        setGroups(Array.isArray(data.groups) ? data.groups : []);
        setActive(0);
      } catch {
        setGroups([]);
      } finally {
        setBusy(false);
      }
    }, 130);
    return () => window.clearTimeout(id);
  }, [q]);

  const go = useCallback((href: string) => {
    setOpen(false);
    setQ("");
    router.push(`/${locale}${href}`);
  }, [locale, router]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(flat.length - 1, i + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    if (e.key === "Enter" && flat[active]) { e.preventDefault(); go(flat[active].href); }
  }

  let index = -1;

  const sectionRows = sectionHits.length ? (
    <div className="mb-1">
      <div className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted">{t(locale, "nav_group_sell")} · {t(locale, "nav_group_stock")} · {t(locale, "nav_group_admin")}</div>
      <ul>
        {sectionHits.map((sec) => {
          index += 1;
          const i = index;
          return (
            <li key={sec.href}>
              <button
                onMouseEnter={() => setActive(i)}
                onClick={() => go(sec.href)}
                data-testid={`search-section-${sec.href.replace(/\//g, "-")}`}
                className={`relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] transition-colors ${i === active ? "bg-accent/10 text-ink before:absolute before:inset-y-1 before:start-0 before:w-[3px] before:rounded-full before:bg-accent" : "hover:bg-surface-2"}`}
              >
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${i === active ? "bg-accent text-accent-ink" : "bg-surface-2 text-muted"}`}>
                  <Icon name={sec.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{t(locale, sec.key as never)}</span>
                <span className="shrink-0 text-[10.5px] text-muted">{t(locale, "nav_group_sell")}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  ) : null;

  const results = !q.trim() ? (
    sectionRows ?? <p className="px-3 py-6 text-center text-xs text-muted">{t(locale, "search_hint")}</p>
  ) : busy && !groups.length ? (
    <p className="px-3 py-6 text-center text-xs text-muted">{t(locale, "loading")}…</p>
  ) : !groups.length ? (
    <p className="px-3 py-6 text-center text-xs text-muted">{t(locale, "no_results")}</p>
  ) : (
    <>
    {sectionRows}
    {groups.map((g) => (
      <div key={g.key} className="mb-1">
        <div className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted">{t(locale, GROUP_LABEL[g.key] as any)}</div>
        <ul>
          {g.items.map((hit) => {
            index += 1;
            const i = index;
            return (
              <li key={hit.id}>
                <button
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(hit.href)}
                  className={`relative flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-[13px] ${i === active ? "bg-accent/10 text-ink before:absolute before:inset-y-1 before:start-0 before:w-[3px] before:rounded-full before:bg-accent" : "hover:bg-surface-2"}`}
                >
                  <span className="min-w-0 truncate">{REPORT_LABEL[hit.label] ? t(locale, REPORT_LABEL[hit.label] as never) : hit.label}</span>
                  {hit.sub ? <span className="shrink-0 text-[11px] text-muted" dir="ltr">{hit.sub}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ))}
    </>
  );

  return (
    <div ref={boxRef} className="relative w-full">
      <div className="flex items-center justify-end gap-2 md:justify-start">
        {/* On a laptop the box is the header's centre; on a phone it is one icon that opens
            the same panel over the page. */}
        <div className="relative hidden w-full md:block">
          <span className="pointer-events-none absolute inset-y-0 start-1.5 my-auto grid h-7 w-7 place-items-center rounded-full bg-accent/12 text-accent">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>
          </span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t(locale, "search_everything")}
            aria-label={t(locale, "search_everything")}
            data-testid="global-search"
            className="h-10 w-full rounded-full border border-line bg-surface ps-11 pe-20 text-[13px] text-ink placeholder:text-muted/80 outline-none transition-shadow focus:border-accent/60 focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.15)]"
          />
          <span className="pointer-events-none absolute inset-y-0 end-2.5 my-auto hidden h-6 items-center rounded-md border border-line bg-surface-2/60 px-1.5 text-[10.5px] font-medium text-muted sm:flex">Ctrl K</span>
        </div>
        {/* On a phone the header carries the box itself, not a magnifier: the same field, the same
            instant results, and the sheet under it lists what matched as the words are typed. */}
        <div className="relative w-full md:hidden">
          <span className="pointer-events-none absolute inset-y-0 start-1.5 my-auto grid h-6 w-6 place-items-center rounded-full bg-accent/12 text-accent">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>
          </span>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t(locale, "search_everything")}
            aria-label={t(locale, "search_everything")}
            data-testid="global-search-mobile-input"
            className="h-10 w-full rounded-full border border-line bg-surface ps-10 pe-3 text-[13px] text-ink placeholder:text-muted/80 outline-none transition-shadow focus:border-accent/60 focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.15)]"
          />
        </div>
      </div>

      {open && mounted ? createPortal(
        <>
          {/* The sheet owns the phone: a scrim under it, and nothing of the page showing
              through the results. It lives on the body, not inside the bar, so the header's
              blur cannot trap it and the full width is real. */}
          <div data-search-sheet className="absolute inset-x-0 top-[calc(100%+0.45rem)] z-[60] rounded-xl border border-line bg-surface p-1.5 shadow-[0_24px_48px_-24px_rgb(15_23_42_/_0.35)] md:hidden">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold">{t(locale, "search_everything")}</span>
              <button onClick={() => setOpen(false)} className="btn-ghost btn-sm min-w-11" aria-label={t(locale, "close")} data-testid="search-sheet-close">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>

            <div className="mt-1 max-h-[60vh] overflow-y-auto">{results}</div>
            <div className="mt-1 flex items-center gap-3 border-t border-line px-1 pt-1.5 text-[10.5px] text-muted">
              <span>↑↓ {t(locale, "search_nav_hint")}</span>
              <span>Enter {t(locale, "search_open_hint")}</span>
            </div>
          </div>
        </>,
        document.body
      ) : null}

      {open ? (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-[60] hidden rounded-2xl border border-line bg-surface p-2 shadow-pop md:block">
          <div className="max-h-[60vh] overflow-y-auto">{results}</div>
          <div className="mt-1 flex items-center gap-3 border-t border-line px-2.5 pt-1.5 text-[10.5px] text-muted">
            <span>↑↓ {t(locale, "search_nav_hint")}</span>
            <span>Enter {t(locale, "search_open_hint")}</span>
            <span className="ms-auto rounded-md border border-line px-1.5 py-0.5">Ctrl K</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

