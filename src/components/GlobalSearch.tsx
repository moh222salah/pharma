"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  batches: "stock_title",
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
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const flat = groups.flatMap((g) => g.items);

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
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onClick); };
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setGroups([]); setBusy(false); return; }
    setBusy(true);
    const controller = new AbortController();
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}&locale=${locale}`, { cache: "no-store", signal: controller.signal });
        const data = await res.json();
        setGroups(Array.isArray(data.groups) ? data.groups : []);
        setActive(0);
      } catch {
        if (!controller.signal.aborted) setGroups([]);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 130);
    return () => { window.clearTimeout(id); controller.abort(); };
  }, [q, locale]);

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
  return (
    <div ref={boxRef} className="relative w-full">
      <div className="flex items-center gap-2">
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
        <button
          onClick={() => { setOpen(true); window.setTimeout(() => inputRef.current?.focus(), 30); }}
          className="btn-ghost btn-sm min-w-11 md:hidden"
          aria-label={t(locale, "search_everything")}
          data-testid="global-search-mobile"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        </button>
      </div>

      {open ? (
        <div className="fixed inset-x-3 top-[4.5rem] z-[60] md:absolute md:inset-x-0 md:top-[calc(100%+0.5rem)]">
          <div className="md:hidden">
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t(locale, "search_everything")}
              aria-label={t(locale, "search_everything")}
              data-testid="global-search-mobile-input"
              className="input"
            />
          </div>
          <div className="mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-line bg-surface p-2 shadow-pop">
            {!q.trim() ? (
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
                            <span className="min-w-0 truncate">{hit.label}</span>
                            {hit.sub ? <span className="shrink-0 text-[11px] text-muted" dir="ltr">{hit.sub}</span> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
