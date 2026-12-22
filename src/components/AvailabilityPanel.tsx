"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fmtDate } from "@/lib/dates";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type BranchRow = { branch_id: string; name_ar: string; code: string; available: number; expired: number; nearest_expiry: string | null };
type Item = { id: string; sku: string; name_ar: string; name_en: string | null; total: number; by_branch: { branch: string; qty: number }[] };
type Suggestion = { id: string; name_ar: string; sku: string; total: number };

export function AvailabilityPanel({
  locale, branches, myBranch, canTransfer, suggestions,
}: {
  locale: Locale;
  branches: { id: string; name_ar: string }[];
  myBranch: string | null;
  canTransfer: boolean;
  suggestions: Suggestion[];
}) {
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const [split, setSplit] = useState<BranchRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (term.trim().length < 2) { setItems(null); return; }
    const mine = ++seq.current;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/availability?q=${encodeURIComponent(term.trim())}`, { cache: "no-store" });
        const json = await res.json();
        if (mine === seq.current) setItems(json.items ?? []);
      } catch {
        if (mine === seq.current) setItems([]);
      } finally {
        if (mine === seq.current) setBusy(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [term]);

  async function showSplit(item: Item) {
    setOpen(item);
    setSplit(null);
    const res = await fetch(`/api/availability?product_id=${item.id}`, { cache: "no-store" });
    const json = await res.json();
    setSplit(json.branches ?? []);
  }

  return (
    <>
      <section className="card card-pad">
        <label className="label" htmlFor="avail-q">{t(locale, "availability_search")}</label>
        <input
          id="avail-q"
          className="input"
          value={term}
          autoComplete="off"
          onChange={(e) => setTerm(e.target.value)}
          placeholder={t(locale, "availability_search")}
        />
        {term.trim().length < 2 ? <p className="mt-2 text-xs text-muted">{t(locale, "availability_empty")}</p> : null}
        {busy ? <div className="skeleton mt-3 h-10 w-full" /> : null}
        {items && !items.length && !busy ? <p className="mt-3 text-sm text-muted">{t(locale, "availability_no_match")}</p> : null}
        {items && items.length ? (
          <ul className="mt-3 divide-y divide-line">
            {items.map((it) => (
              <li key={it.id}>
                <button className="flex w-full items-center justify-between gap-3 py-2 text-start" onClick={() => showSplit(it)}>
                  <span className="min-w-0">
                    <span className="block truncate">{it.name_ar}</span>
                    <span className="block truncate text-xs text-muted" dir="ltr">{it.sku}</span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block tabular-nums">{it.total}</span>
                    <span className="block text-[11px] text-muted">{it.by_branch.filter((b) => b.qty > 0).length} {locale === "ar" ? "فروع" : "branches"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {open ? (
        <section className="card card-pad mt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="h2 truncate">{open.name_ar}</h2>
              <p className="text-xs text-muted" dir="ltr">{open.sku}</p>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => { setOpen(null); setSplit(null); }}>
              {t(locale, "close")}
            </button>
          </div>

          {!split ? <div className="skeleton mt-3 h-16 w-full" /> : (
            <ul className="mt-3 space-y-2">
              {split.map((b) => (
                <li key={b.branch_id} className="rounded-xl border border-line p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{b.name_ar}{b.branch_id === myBranch ? <span className="ms-1 text-[11px] text-muted">({t(locale, "my_branch")})</span> : null}</span>
                    <span className="tabular-nums" dir="ltr">{b.available}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {b.available === 0 ? <span>{t(locale, "no_stock_branch")}</span> : (
                      <span>{t(locale, "nearest_expiry_label")}: <span dir="ltr">{b.nearest_expiry ? fmtDate(b.nearest_expiry) : "—"}</span></span>
                    )}
                    {b.expired > 0 ? <span className="text-danger">{t(locale, "branch_expired")}: <span dir="ltr">{b.expired}</span></span> : null}
                  </div>
                  {canTransfer && b.available > 0 && b.branch_id !== myBranch ? (
                    <Link className="btn-ghost btn-sm mt-2 inline-flex" href={`/${locale}/transfers?from=${b.branch_id}`}>
                      {t(locale, "request_transfer")}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {!open && suggestions.length ? (
        <section className="card card-pad mt-4">
          <h2 className="h2 mb-2">{t(locale, "low_stock")}</h2>
          <ul className="space-y-1.5 text-sm">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button className="flex w-full items-center justify-between gap-2 py-1 text-start" onClick={() => showSplit({ ...s, name_en: null, by_branch: [] })}>
                  <span className="truncate">{s.name_ar}</span>
                  <span className={`shrink-0 tabular-nums ${s.total === 0 ? "text-danger" : "text-warn"}`} dir="ltr">{s.total}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
