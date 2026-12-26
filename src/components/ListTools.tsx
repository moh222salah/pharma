"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { num } from "@/lib/money";

/** Numbers only, no bidi isolates: the surrounding row is RTL and the pieces are laid out in the
 *  order they are written, so "1–25 من 147" reads the way it is said. */
function plain(locale: Locale, value: number) {
  return num(value, locale).replace(/[\u2066\u2069]/g, "");
}
import { t, type Dict, type Locale } from "@/lib/i18n";

type Row = HTMLTableRowElement;

/**
 * Everything a list needs: filter as you type, sort by any column, and page through
 * the result. It works on the rows already in the page, so a few hundred rows answer
 * as fast as the cashier types and no request is made.
 */
export function ListTools({
  target, placeholder, locale, pageSize = 25,
}: {
  target: string;
  placeholder: string;
  locale: Locale;
  pageSize?: number;
}) {
  const key = (k: keyof Dict) => t(locale, k);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(pageSize);
  const [total, setTotal] = useState(-1); // -1: not counted yet
  const [shown, setShown] = useState(0);
  const wired = useRef(false);

  const cardsOf = () =>
    [...document.querySelectorAll<HTMLElement>(`[data-list="${target}"] [data-row]`)];

  const rows = useMemo(() => {
    const table = typeof document === "undefined" ? null : document.querySelector(`[data-table="${target}"]`);
    return table ? ([...table.querySelectorAll<Row>("tbody tr[data-row]")] as Row[]) : [];
  }, [target]);

  // Headers sort on click. A column whose cells are mostly numbers or dates sorts by
  // value, everything else sorts as text, so no screen has to declare its types.
  useEffect(() => {
    const table = document.querySelector(`[data-table="${target}"]`);
    if (!table || wired.current) return;
    const heads = [...table.querySelectorAll<HTMLTableCellElement>("thead th")];
    heads.forEach((th, index) => {
      if (!th.textContent?.trim()) return;
      th.classList.add("cursor-pointer", "select-none");
      th.dataset.col = String(index);
      th.addEventListener("click", () => {
        setSort((prev) => (prev?.col === index ? { col: index, dir: prev.dir === 1 ? -1 : 1 } : { col: index, dir: 1 }));
      });
    });
    wired.current = true;
  }, [target]);

  useEffect(() => {
    const table = document.querySelector(`[data-table="${target}"]`);
    if (!table) {
      // Screens that are only cards have no table to count from.
      const needle = q.trim().toLowerCase();
      const cards = cardsOf();
      const matched = cards.filter((c) => !needle || (c.textContent ?? "").toLowerCase().includes(needle));
      const current = Math.min(page, Math.max(1, Math.ceil(matched.length / size)) - 1);
      if (current !== page) setPage(current);
      const slice = new Set(matched.slice(current * size, current * size + size));
      for (const card of cards) card.hidden = !slice.has(card);
      setTotal(matched.length);
      setShown(slice.size);
      return;
    }
    const body = table.querySelector("tbody");
    const all = [...table.querySelectorAll<Row>("tbody tr[data-row]")] as Row[];
    const needle = q.trim().toLowerCase();

    const textOf = (row: Row, col: number) => (row.cells[col]?.textContent ?? "").trim();
    const valueOf = (row: Row, col: number) => {
      const raw = textOf(row, col).replace(/[^\d./:-]/g, "");
      const asNumber = Number(raw.replace(/,/g, ""));
      if (raw && !Number.isNaN(asNumber)) return asNumber;
      const asDate = Date.parse(raw.replace(/(\d{2})\/(\d{2})\/(\d{4})/, "$3-$2-$1"));
      return Number.isNaN(asDate) ? null : asDate;
    };

    let kept = all.filter((row) => !needle || (row.textContent ?? "").toLowerCase().includes(needle));
    if (sort) {
      const numeric = kept.filter((r) => valueOf(r, sort.col) !== null).length > kept.length * 0.7;
      kept = [...kept].sort((a, b) => {
        if (numeric) return ((valueOf(a, sort.col) ?? 0) - (valueOf(b, sort.col) ?? 0)) * sort.dir;
        return textOf(a, sort.col).localeCompare(textOf(b, sort.col), locale === "ar" ? "ar" : "en") * sort.dir;
      });
    }
    setTotal(kept.length);
    const pages = Math.max(1, Math.ceil(kept.length / size));
    const current = Math.min(page, pages - 1);
    if (current !== page) setPage(current);
    const start = current * size;
    const slice = new Set(kept.slice(start, start + size));
    for (const row of all) row.hidden = !slice.has(row);
    setShown(slice.size);

    // The same window applies to the card list a phone shows instead of the table.
    const cards = cardsOf();
    if (cards.length) {
      const matched = cards.filter((c) => !needle || (c.textContent ?? "").toLowerCase().includes(needle));
      const window = matched.slice(start, start + size);
      for (const card of cards) card.hidden = !window.includes(card);
    }

    // The sorted order has to reach the DOM too, not only the page slice.
    if (body) for (const row of kept) body.appendChild(row);
  }, [q, sort, page, size, target, locale, rows.length]);

  const pages = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : page * size + 1;
  const to = Math.min(total, page * size + shown);

  return (
    <div className="mb-3" data-testid={`tools-${target}`}>
      <div className="relative w-full">
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(0); }}
          placeholder={placeholder}
          aria-label={placeholder}
          data-testid={`filter-${target}`}
          className="input ps-9"
        />
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
        </svg>
      </div>
      {/* Nothing to page through: a range of 0–0 and a pager of 1/1 reads as a fault, so the
          row is replaced by one plain line. */}
      {total < 0 ? null : total === 0 ? (
        <div className="mt-2 text-xs text-muted" data-testid={`noresults-${target}`}>{key("no_results")}</div>
      ) : (
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1">
          <button className="btn-ghost btn-sm min-w-[44px] px-2" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}
                  aria-label={key("page_prev")} data-testid={`prev-${target}`}>‹</button>
          <span className="whitespace-nowrap text-xs tabular-nums text-muted" data-testid={`page-${target}`} dir="ltr">
            {plain(locale, page + 1)} / {plain(locale, pages)}
          </span>
          <button className="btn-ghost btn-sm min-w-[44px] px-2" onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}
                  aria-label={key("page_next")} data-testid={`next-${target}`}>›</button>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          {/* Pure numerals, one span, no direction to get wrong: «1–25 / 147». */}
          <span className="truncate text-xs tabular-nums text-muted" data-testid={`count-${target}`} dir="ltr">
            {plain(locale, from)}–{plain(locale, to)} / {plain(locale, total)}
          </span>
          <select className="input w-auto py-1.5 text-xs" value={size} aria-label={key("rows_per_page")}
                  data-testid={`size-${target}`} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}>
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      )}
    </div>
  );
}
