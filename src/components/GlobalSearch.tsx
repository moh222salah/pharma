"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { t, type Locale } from "@/lib/i18n";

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

  const flat = groups.flatMap((g) => g.items);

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

  const results = !q.trim() ? (
    <p className="px-3 py-6 text-center text-xs text-muted">{t(locale, "search_hint")}</p>
  ) : busy && !groups.length ? (
    <p className="px-3 py-6 text-center text-xs text-muted">{t(locale, "loading")}…</p>
  ) : !groups.length ? (
    <p className="px-3 py-6 text-center text-xs text-muted">{t(locale, "no_results")}</p>
  ) : (
    groups.map((g) => (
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
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start text-sm ${i === active ? "bg-accent-soft text-ink" : "hover:bg-surface-2"}`}
                >
                  <span className="min-w-0 truncate">{REPORT_LABEL[hit.label] ? t(locale, REPORT_LABEL[hit.label] as never) : hit.label}</span>
                  {hit.sub ? <span className="shrink-0 text-[11px] text-muted" dir="ltr">{hit.sub}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ))
  );

  return (
    <div ref={boxRef} className="relative w-full">
      <div className="flex items-center justify-end gap-2 md:justify-start">
        {/* On a laptop the box is the header's centre; on a phone it is one icon that opens
            the same panel over the page. */}
        <div className="relative hidden w-full md:block">
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t(locale, "search_everything")}
            aria-label={t(locale, "search_everything")}
            data-testid="global-search"
            className="h-11 w-full rounded-2xl border border-line bg-surface-2/70 ps-10 pe-16 text-sm outline-none transition-colors focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/20"
          />
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <span className="pointer-events-none absolute inset-y-0 end-3 my-auto hidden h-6 items-center rounded-md border border-line px-1.5 text-[11px] text-muted sm:flex">Ctrl K</span>
        </div>
        {/* On a phone the header carries the box itself, not a magnifier: the same field, the same
            instant results, and the sheet under it lists what matched as the words are typed. */}
        <div className="relative w-full md:hidden">
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={t(locale, "search_everything")}
            aria-label={t(locale, "search_everything")}
            data-testid="global-search-mobile-input"
            className="h-11 w-full rounded-xl border border-line bg-surface-2/70 ps-9 pe-2 text-[13px] outline-none transition-colors focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/20"
          />
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute inset-y-0 start-2.5 my-auto h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        </div>
      </div>

      {open && mounted ? createPortal(
        <>
          {/* The sheet owns the phone: a scrim under it, and nothing of the page showing
              through the results. It lives on the body, not inside the bar, so the header's
              blur cannot trap it and the full width is real. */}
          <div className="fixed inset-0 z-[58] bg-ink/35 backdrop-blur-[1px] md:hidden" onClick={() => setOpen(false)} aria-hidden />
          <div data-search-sheet className="fixed inset-x-0 top-16 z-[60] rounded-b-3xl border-b border-line bg-bg p-3 shadow-pop md:hidden">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold">{t(locale, "search_everything")}</span>
              <button onClick={() => setOpen(false)} className="btn-ghost btn-sm min-w-11" aria-label={t(locale, "close")} data-testid="search-sheet-close">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>

            <div className="mt-2 max-h-[calc(100dvh-11rem)] overflow-y-auto">{results}</div>
          </div>
        </>,
        document.body
      ) : null}

      {open ? (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-[60] hidden rounded-2xl border border-line bg-surface p-2 shadow-pop md:block">
          <div className="max-h-[60vh] overflow-y-auto">{results}</div>
        </div>
      ) : null}
    </div>
  );
}

