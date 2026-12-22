"use client";

import { useEffect } from "react";

/**
 * Copies each column heading onto its cells, so a phone can lay a row out as a labelled card
 * (see .table-cards in globals.css). Tables that arrive later, after a fetch, are picked up too.
 */
export function TableCards() {
  useEffect(() => {
    let frame = 0;
    const label = () => {
      for (const table of document.querySelectorAll<HTMLTableElement>("table.table")) {
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
        if (!heads.length) continue;
        table.classList.add("table-cards");
        for (const row of table.querySelectorAll<HTMLTableRowElement>("tbody tr, tfoot tr")) {
          [...row.cells].forEach((cell, i) => {
            const text = cell.colSpan > 1 ? "" : heads[i] ?? "";
            if (cell.dataset.label !== text) cell.dataset.label = text;
          });
        }
      }
    };
    label();
    const watch = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(label);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  return null;
}
