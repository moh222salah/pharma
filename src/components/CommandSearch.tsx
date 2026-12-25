"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { t, type Dict, type Locale } from "@/lib/i18n";

/**
 * Ctrl/Cmd + K opens the same list of places from anywhere, filtered as you type.
 * The cashier keeps its own scan box; this one is for moving between screens.
 */
export function CommandSearch({ locale, items }: { locale: Locale; items: { href: string; key: keyof Dict }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((v) => !v); }
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const all = items.map((i) => ({ ...i, label: t(locale, i.key) }));
    if (!q.trim()) return all;
    return all.filter((i) => i.label.toLowerCase().includes(q.trim().toLowerCase()));
  }, [items, q, locale]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onClick={() => setOpen(false)}>
      <div className="w-full max-w-lg animate-pop-in overflow-hidden rounded-2xl border border-line bg-surface shadow-pop" onClick={(e) => e.stopPropagation()}>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} data-testid="command-input"
               placeholder={`${t(locale, "search_placeholder")}  ·  Ctrl K`}
               className="w-full border-b border-line bg-transparent px-4 py-3.5 text-sm outline-none" />
        <ul className="max-h-80 overflow-y-auto p-2">
          {results.map((r) => (
            <li key={r.href}>
              <button className="w-full rounded-lg px-3 py-2.5 text-start text-sm hover:bg-surface-2"
                      onClick={() => { setOpen(false); router.push(`/${locale}/${r.href}`); }}>
                {r.label}
              </button>
            </li>
          ))}
          {!results.length ? <li className="px-3 py-6 text-center text-sm text-muted">{t(locale, "empty_checked")}</li> : null}
        </ul>
      </div>
    </div>
  );
}
