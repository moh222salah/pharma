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
const SECTIONS: { href: string; key: string; icon: string; group: string }[] = [
  { href: "/pos", key: "nav_pos", icon: "pos", group: "nav_group_sell" },
  { href: "/sales", key: "nav_sales", icon: "sales", group: "nav_group_sell" },
  { href: "/stock", key: "nav_stock", icon: "stock", group: "nav_group_stock" },
  { href: "/customers", key: "nav_customers", icon: "customers", group: "nav_group_sell" },
  { href: "/reports", key: "nav_reports", icon: "reports", group: "nav_group_admin" },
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
  const [pos, setPos] = useState<{ top: number; left: number; right: number; width: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputMobileRef = useRef<HTMLInputElement>(null);
  const navigating = useRef(false);
  // The panel hangs on the body, not inside the field: a click on a result is not an outside
  // click, and the field alone cannot tell the difference.
  const panelRef = useRef<HTMLDivElement>(null);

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
      const t = e.target as Node;
      if (boxRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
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
    if (!open) { navigating.current = false; return; }
    // One entry behind the sheet: the phone's back gesture closes it instead of leaving
    // the screen the person was reading.
    window.history.pushState({ search: true }, "");
    return () => {
      if (!navigating.current && window.history.state && (window.history.state as any).search) window.history.back();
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

  // The panel is a child of the body, hung under the field: the header is sticky and clipped, and a
  // panel inside it was rendered but never seen.
  const place = useCallback(() => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    const vw = window.innerWidth;
    const width = vw < 768 ? vw - 16 : Math.min(560, Math.max(320, box.width));
    // RTL: the panel's leading edge is its right edge, and it follows the field's right edge.
    const right = vw < 768 ? 8 : Math.max(8, Math.round(vw - box.right));
    const left = vw < 768 ? 8 : Math.max(8, Math.round(box.left));
    setPos({ top: Math.round(box.bottom + 8), left, right, width: Math.round(width) });
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);

  const go = useCallback((href: string) => {
    // The panel keeps one history entry behind it so the phone's back gesture closes it. Leaving
    // through a result is not that: the entry is left in place, or its pop races the push and the
    // click lands back on the screen the cashier was already on.
    navigating.current = true;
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
      <div className="pb-1 ps-11 pe-3 pt-1.5 text-[11px] font-semibold text-muted">{t(locale, "search_sections")}</div>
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
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{t(locale, sec.key as never)}</span>{" "}
                  <span className="text-[11px] font-normal text-muted">{t(locale, sec.group as never)}</span>
                </span>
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
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-semibold">{REPORT_LABEL[hit.label] ? t(locale, REPORT_LABEL[hit.label] as never) : hit.label}</span>
                    {hit.sub ? <span className="text-[11px] font-normal text-muted" dir="ltr"> {hit.sub}</span> : null}
                  </span>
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
            placeholder={t(locale, "header_search_placeholder")}
            aria-label={t(locale, "search_everything")}
            data-testid="global-search"
            className="h-11 w-full rounded-full border border-line bg-surface ps-11 pe-20 text-[13px] text-ink placeholder:text-muted/80 outline-none transition-shadow focus:border-accent/60 focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.15)]"
          />
          <span className="pointer-events-none absolute inset-y-0 end-2.5 my-auto hidden h-6 items-center rounded-md border border-line bg-surface-2/60 px-1.5 text-[10.5px] font-medium text-muted sm:flex">Ctrl K</span>
        </div>
        {/* On a phone the header carries the box itself, not a magnifier: the same field, the same
            instant results, and the sheet under it lists what matched as the words are typed. */}
        <div className="relative flex min-h-10 w-full items-center md:hidden" dir={locale === "ar" ? "rtl" : "ltr"}
             onClick={(e) => { if (e.target === e.currentTarget) inputMobileRef.current?.focus(); }}>
          <span className="pointer-events-none absolute inset-y-0 start-1 my-auto grid h-[24px] w-[24px] place-items-center rounded-full bg-accent/10 text-accent">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4-4" /></svg>
          </span>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t(locale, "header_search_placeholder")}
            aria-label={t(locale, "search_everything")}
            ref={inputMobileRef}
            data-testid="global-search-mobile-input"
            className="h-[34px] w-full rounded-[11px] border border-line bg-surface ps-8 pe-2 text-start text-[12.5px] text-ink placeholder:text-muted/80 outline-none transition-shadow focus:border-accent/60 focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.14)]"
          />
        </div>
      </div>

      {open && mounted ? createPortal(
        <>
          {/* The sheet owns the phone: a scrim under it, and nothing of the page showing
              through the results. It lives on the body, not inside the bar, so the header's
              blur cannot trap it and the full width is real. */}
          <div ref={panelRef} data-search-sheet style={{ top: pos?.top ?? 0, right: pos?.right ?? 0, width: pos?.width ?? 0 }}
               className="fixed z-[70] rounded-xl border border-line bg-surface p-1.5 pt-2 shadow-[0_24px_48px_-24px_rgb(15_23_42_/_0.35)] md:hidden">
            <button onClick={() => setOpen(false)} aria-label={t(locale, "close")} data-testid="search-sheet-close"
                    className="absolute start-1 top-1 z-10 grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>

            <div className="mt-1 max-h-[60vh] overflow-y-auto">{results}</div>
            <div className="mt-1 flex items-center gap-3 border-t border-line px-1 pt-1.5 text-[10.5px] text-muted">
              <span>↑↓ {t(locale, "search_nav_hint")}</span>
              <span>Enter {t(locale, "search_open_hint")}</span>
            </div>
          </div>
        </>,
        document.body
      ) : null}

      {open && pos ? createPortal(
        <div ref={panelRef} style={{ top: pos.top, right: pos.right, width: pos.width }} className="fixed z-[70] hidden rounded-xl border border-line bg-surface p-1.5 shadow-[0_24px_48px_-24px_rgb(15_23_42_/_0.35)] md:block" data-testid="search-desktop-panel">
          <div className="max-h-[60vh] overflow-y-auto">{results}</div>
          <div className="mt-1 flex items-center gap-3 border-t border-line px-2.5 pt-1.5 text-[10.5px] text-muted">
            <span>↑↓ {t(locale, "search_nav_hint")}</span>
            <span>Enter {t(locale, "search_open_hint")}</span>
            <span className="ms-auto rounded-md border border-line px-1.5 py-0.5">Ctrl K</span>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}

