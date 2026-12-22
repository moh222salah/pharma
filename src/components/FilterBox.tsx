"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A search box that filters the rows already on the page, so a list of a few hundred
 * rows answers as fast as the cashier types. Rows carry data-row; the count updates
 * with the filter so nobody wonders whether it worked.
 */
export function FilterBox({ target, placeholder, count }: { target: string; placeholder: string; count?: number }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<number | null>(count ?? null);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const table = document.querySelector(`[data-table="${target}"]`);
    if (!table) return;
    const rows = [...table.querySelectorAll<HTMLElement>("tbody tr[data-row]")];
    const needle = q.trim().toLowerCase();
    let visible = 0;
    for (const row of rows) {
      // data-row may be a bare marker or a searchable summary; either way the row's text counts.
      const haystack = (row.dataset.row && row.dataset.row !== "true" ? row.dataset.row : row.textContent) || "";
      const hit = !needle || haystack.toLowerCase().includes(needle);
      row.hidden = !hit;
      if (hit) visible += 1;
    }
    setShown(visible);
  }, [q, target]);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="relative min-w-[220px] flex-1">
        <input
          ref={box}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          data-testid={`filter-${target}`}
          className="input ps-9"
        />
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
        </svg>
      </div>
      {shown !== null ? <span className="text-xs tabular-nums text-muted" data-testid={`count-${target}`}>{shown}</span> : null}
    </div>
  );
}
