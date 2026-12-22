"use client";

import { useState } from "react";
import { describeConflict, type ConflictRow } from "@/lib/conflicts";
import { fmtDateTime } from "@/lib/dates";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Row = ConflictRow & { id: string; branch_ar?: string | null };

/**
 * Every sync conflict is a task: a sentence about what happened, what to do about it,
 * and one control that closes it once someone has decided. Nothing here disappears
 * because it scrolled off a report.
 */
export function ConflictTasks({ locale, rows, resolvedCount }: { locale: Locale; rows: Row[]; resolvedCount: number }) {
  const [items, setItems] = useState(rows);
  const [resolved, setResolved] = useState(resolvedCount);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolve(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/conflicts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, note: note.trim() || undefined }),
      });
      if (!res.ok) {
        setError(t(locale, "error_generic"));
        return;
      }
      setItems(items.filter((r) => r.id !== id));
      setResolved(resolved + 1);
      setOpenNote(null);
      setNote("");
    } catch {
      setError(t(locale, "error_generic"));
    } finally {
      setBusy(false);
    }
  }

  if (!items.length) {
    return (
      <div className="rounded-xl border border-line p-3 text-sm text-muted" data-testid="conflicts-empty">
        {t(locale, "conflict_none_open")}
        {resolved ? <span className="ms-1 text-xs">· {resolved} {t(locale, "conflict_resolved_count")}</span> : null}
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {items.map((c) => {
        const said = describeConflict(locale, c);
        return (
          <li key={c.id} className="rounded-xl border border-line p-3" data-testid="conflict-row">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm">{said.headline}</div>
                <div className="mt-1 text-xs text-muted">{said.action}</div>
                <div className="mt-1 text-[11px] text-muted">
                  <span dir="ltr">{fmtDateTime(c.created_at)}</span>
                  {c.branch_ar ? <span> · {c.branch_ar}</span> : null}
                </div>
              </div>
              {openNote === c.id ? (
                <div className="flex w-full flex-col gap-2 sm:w-64">
                  <input
                    className="input py-1.5 text-sm"
                    placeholder={t(locale, "conflict_note_placeholder")}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <button className="btn-primary btn-sm" disabled={busy} onClick={() => resolve(c.id)}>
                      {t(locale, "conflict_confirm_resolve")}
                    </button>
                    <button className="btn-ghost btn-sm" onClick={() => { setOpenNote(null); setNote(""); }}>
                      {t(locale, "cancel")}
                    </button>
                  </div>
                </div>
              ) : (
                <button className="btn-ghost btn-sm shrink-0" onClick={() => { setOpenNote(c.id); setNote(""); }}>
                  {t(locale, "conflict_resolve")}
                </button>
              )}
            </div>
          </li>
        );
      })}
      {error ? <li className="text-sm text-danger">{error}</li> : null}
    </ul>
  );
}
