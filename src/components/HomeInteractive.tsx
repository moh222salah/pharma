"use client";

import Link from "next/link";
import { Children, useMemo, useState, type ReactNode } from "react";
import { invoiceCount, t, type Locale } from "@/lib/i18n";

/* The home screen's working parts. Everything here narrows, opens and closes in place: a
   pharmacist reading the day should never lose the page to read one row, and should never
   have to hunt for the way back to what they were looking at. */

export type NeedKey = "low" | "out" | "expiring" | "open_shifts";

export type NeedRow = { label: string; sub?: string; meta?: string; href: string };

export function NeedsDoors({
  locale,
  needs,
  detail,
  screens,
  hide = [],
}: {
  locale: Locale;
  needs: Record<NeedKey, number>;
  detail: Record<NeedKey, NeedRow[]>;
  screens: Record<NeedKey, string>;
  /** The doors this person may not open: a stock figure is not offered to a role that may not see one. */
  hide?: NeedKey[];
}) {
  const [open, setOpen] = useState<NeedKey | null>(null);
  const tiles = ([
    ["low", "needs_low_stock", "warn"],
    ["out", "needs_out_of_stock", "danger"],
    ["expiring", "needs_near_expiry", "warn"],
    ["open_shifts", "needs_open_shifts", "accent"],
  ] as const).filter(([k]) => !hide.includes(k));

  const rows = open ? detail[open] : [];
  const total = tiles.reduce((n, [k]) => n + needs[k], 0);
  if (total === 0) {
    return (
      <p className="flex items-center gap-2 py-2 text-sm text-muted" data-needs-calm>
        <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-surface-2 text-success">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 13l4 4L19 7" /></svg>
        </span>
        {t(locale, "needs_calm")}
      </p>
    );
  }
  const label = open ? t(locale, tiles.find(([k]) => k === open)![1] as any) : "";

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {tiles.filter(([key]) => needs[key] > 0).map(([key, labelKey, tone]) => {
          const count = needs[key];
          const isOpen = open === key;
          return (
            <button
              key={key}
              type="button"
              aria-expanded={isOpen}
              aria-controls="needs-detail"
              onClick={() => setOpen(isOpen ? null : key)}
              className={`press-soft group flex min-h-[64px] flex-col justify-between rounded-xl border bg-surface px-3 py-2 text-start transition-colors hover:bg-surface-2 ${
                isOpen ? "border-accent/50" : "border-line hover:border-accent/40"
              }`}
              data-need={key}
              data-count={count}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                {count > 0 ? (
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 rounded-full ${tone === "danger" ? "bg-danger" : tone === "accent" ? "bg-accent" : "bg-warn"}`}
                  />
                ) : null}
                {t(locale, labelKey as any)}
              </span>
              <span className="flex items-baseline justify-between gap-1">
                <span className="text-xl font-bold tabular-nums leading-none" dir="ltr">
                  {count}
                </span>
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden
                  className={`h-4 w-4 text-muted transition-transform ${isOpen ? "rotate-90" : "group-hover:-translate-x-0.5 rtl:rotate-180"}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </span>
            </button>
          );
        })}
      </div>

      {/* The rows behind the count, opened where the count is: no page load, no losing your
          place. Every row still leads to the screen where the thing is fixed. */}
      {open ? (
        <div id="needs-detail" className="need-panel mt-3 rounded-xl border border-line bg-surface-2 p-3" data-need-panel={open}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">{label}</span>
            <div className="flex items-center gap-1">
              <Link href={screens[open]} className="press-soft inline-flex min-h-[32px] items-center rounded-lg px-2 text-xs font-semibold text-accent hover:bg-surface">
                {t(locale, "open_screen")}
              </Link>
              <button
                type="button"
                onClick={() => setOpen(null)}
                aria-label={t(locale, "close")}
                className="press-soft inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-fg"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>
          {rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map((r, i) => (
                <li key={`${open}-${i}`}>
                  <Link
                    href={r.href}
                    className="press-soft flex min-h-[44px] items-center justify-between gap-2 py-2 text-sm transition-colors hover:text-accent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{r.label}</span>
                      {r.sub ? <span className="block text-[11px] leading-tight text-muted">{r.sub}</span> : null}
                    </span>
                    {r.meta ? (
                      <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted" dir="ltr">
                        {r.meta}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-2 text-sm text-muted">{t(locale, "empty_checked")}</p>
          )}
        </div>
      ) : null}
    </>
  );
}

export type SaleRow = {
  id: string;
  serial: string;
  time: string;
  branch: string;
  totalText: string;
  offline: boolean;
  method: "cash" | "card" | "other";
  /** How the invoice stands: settled, on account, or voided. */
  state?: "paid" | "credit" | "void";
  /** The person who rang it, by their own name, and whether it was a direct sale. */
  by?: string;
  direct?: boolean;
};

const LATIN = "٠١٢٣٤٥٦٧٨٩";

/** A search box that reads what a cashier types: Latin or Arabic digits, with or without the
 *  separator the receipt prints. */
function normalise(v: string) {
  return v
    .replace(/[٠-٩]/g, (d) => String(LATIN.indexOf(d)))
    .replace(/[^0-9a-zA-Z]/g, "")
    .toLowerCase();
}

export function InvoiceList({ locale, rows, initial = 12 }: { locale: Locale; rows: SaleRow[]; initial?: number }) {
  const [term, setTerm] = useState("");
  const [method, setMethod] = useState<"all" | "cash" | "card" | "other">("all");
  const [limit, setLimit] = useState(initial);

  const filtered = useMemo(() => {
    const needle = normalise(term);
    return rows.filter((r) => {
      if (method !== "all" && r.method !== method) return false;
      if (!needle) return true;
      return normalise(r.serial).includes(needle) || normalise(r.totalText).includes(needle);
    });
  }, [rows, term, method]);

  const shown = filtered.slice(0, limit);
  const active = term !== "" || method !== "all";
  const chips = [
    ["all", "all_time"],
    ["cash", "today_cash"],
    ["card", "today_card"],
    ["other", "other_methods"],
  ] as const;

  return (
    <>
      {/* On a phone the search takes its own line and the chips take the next: side by side the
          chips were pushed past the card's edge and the last one was clipped to a stub. */}
      <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1">
          <input
            type="search"
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              setLimit(initial);
            }}
            placeholder={t(locale, "search_invoices")}
            aria-label={t(locale, "search_invoices")}
            className="input h-9 w-full pe-9 text-sm [&::-webkit-search-cancel-button]:hidden"
            data-invoice-search
          />
          {term ? (
            <button
              type="button"
              onClick={() => {
                setTerm("");
                setLimit(initial);
              }}
              aria-label={t(locale, "clear_filter")}
              className="press-soft absolute end-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
            >
              <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1 overflow-x-auto pb-0.5" role="group" aria-label={t(locale, "by_payment")}>
          {chips.map(([key, labelKey]) => (
            <button
              key={key}
              type="button"
              aria-pressed={method === key}
              onClick={() => {
                setMethod(key);
                setLimit(initial);
              }}
              className={`press-soft min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                method === key ? "border-accent/50 bg-accent/10 text-accent" : "border-line text-muted hover:bg-surface-2 hover:text-fg"
              }`}
              data-invoice-chip={key}
            >
              {t(locale, labelKey as any)}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-muted">
        <span className="tabular-nums" data-invoice-count>
          {invoiceCount(locale, filtered.length)}
        </span>
        {active ? (
          <button
            type="button"
            onClick={() => {
              setTerm("");
              setMethod("all");
              setLimit(initial);
            }}
            className="press-soft inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 font-semibold text-accent hover:bg-surface-2"
          >
            {t(locale, "clear_filter")}
          </button>
        ) : null}
      </div>

      {shown.length ? (
        <ul className="divide-y divide-line">
          {shown.map((s) => (
            <li key={s.id}>
              {/* The whole row is the target: a serial number on its own is a 34×16 box, which
                  is not a thumb target, and a cashier taps the row anyway. */}
              <Link
                href={`/${locale}/receipt/${s.id}`}
                className="press-soft flex min-h-[44px] items-center justify-between gap-2 py-2 transition-colors hover:text-accent"
              >
                <span className="min-w-0">
                  <span className="block font-mono text-sm text-accent" dir="ltr">
                    #{s.serial}
                  </span>
                  <span className="block text-[11px] leading-tight text-muted">
                    {s.branch} · <span dir="ltr">{s.time}</span>
                    {/* Who rang it: the person's own name, on every row, so a direct sale can be
                        read back to the man who made it and not to a generic "admin". */}
                    {s.by ? <span className="whitespace-nowrap"> · {s.by}</span> : null}
                    {s.direct ? <span className="ms-1 whitespace-nowrap font-semibold text-accent">· {t(locale, "invoice_direct")}</span> : null}
                    {s.offline ? <span className="ms-1 whitespace-nowrap text-warn">· {t(locale, "offline_sale")}</span> : null}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="tabular-nums text-sm">{s.totalText}</span>
                  <span className={`invoice-pill ${s.state === "void" ? "invoice-pill-void" : s.state === "credit" ? "invoice-pill-credit" : "invoice-pill-paid"}`}>
                    {t(locale, s.state === "void" ? "invoice_void" : s.state === "credit" ? "invoice_credit" : "invoice_paid")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-3 text-sm text-muted">{t(locale, "no_match")}</p>
      )}

      {filtered.length > initial ? (
        <button
          type="button"
          onClick={() => setLimit(limit >= filtered.length ? initial : filtered.length)}
          aria-expanded={limit >= filtered.length}
          className="press-soft mt-2 inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-accent"
        >
          {limit >= filtered.length ? t(locale, "show_less") : `${t(locale, "show_more")} (${filtered.length - limit})`}
        </button>
      ) : null}
    </>
  );
}

/** A list that shows its head and opens the rest where it stands. */
export function ShowMore({
  children,
  initial = 4,
  listClassName,
  locale,
}: {
  children: ReactNode;
  initial?: number;
  listClassName?: string;
  locale: Locale;
}) {
  const items = Children.toArray(children);
  const [open, setOpen] = useState(false);
  if (items.length <= initial) return <ul className={listClassName}>{items}</ul>;
  return (
    <>
      <ul className={listClassName}>{open ? items : items.slice(0, initial)}</ul>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="press-soft mt-1 inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-accent"
      >
        {open ? t(locale, "show_less") : `${t(locale, "show_more")} (${items.length - initial})`}
      </button>
    </>
  );
}
