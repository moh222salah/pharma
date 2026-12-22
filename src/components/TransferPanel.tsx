"use client";

import { useState } from "react";
import { fmtDate } from "@/lib/dates";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Batch = { batch_id: string; batch_no: string; expiry_date: string; qty_on_hand: number; name_ar: string; sku: string };
type Transfer = { id: string; number: string; status: string; sent_at: string; from_ar: string; to_ar: string; qty: number; discrepancy: string | null; notes?: string | null };

export function TransferPanel({
  locale, branches, stock, transfers, defaultFrom, myBranch, isOwner,
}: {
  locale: Locale;
  branches: { id: string; name_ar: string }[];
  stock: Batch[];
  transfers: Transfer[];
  defaultFrom: string;
  myBranch: string | null;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(branches.find((b) => b.id !== defaultFrom)?.id ?? "");
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receiving, setReceiving] = useState<{ id: string; lines: any[] } | null>(null);

  async function send() {
    const lines = Object.entries(picked).filter(([, q]) => q > 0).map(([batch_id, qty]) => ({ batch_id, qty }));
    if (!lines.length || !to) { setMsg(t(locale, "error_generic")); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/transfers", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from_branch: from, to_branch: to, notes, lines }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setMsg(`${t(locale, "transfer_sent")} · ${data.number}`); setPicked({}); setNotes(""); router.refresh(); }
      else setMsg(data.error === "not_enough_stock" ? `${t(locale, "stock_left")} ${t(locale, "error_generic")}` : t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  async function openReceive(id: string) {
    const res = await fetch(`/api/transfers/${id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setReceiving({ id, lines: data.lines.map((l: any) => ({ ...l, input: l.qty })) });
  }

  async function submitReceive() {
    if (!receiving) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/transfers/${receiving.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "receive", lines: receiving.lines.map((l) => ({ line_id: l.id, qty: l.input })) }),
      });
      if (res.ok) { setMsg(t(locale, "transfer_received")); setReceiving(null); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  const myBranchName = branches.find((b) => b.id === myBranch)?.name_ar;
  const canReceive = (tr: Transfer) => tr.status === "sent" && (isOwner || tr.to_ar === myBranchName);

  return (
    <div className="space-y-4">
      <section className="card card-pad">
        <h2 className="h2 mb-3">{t(locale, "new_transfer")}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="label">{t(locale, "from_branch")}</label>
            <select aria-label={t(locale, "from_branch")} className="input" value={from} onChange={(e) => { setFrom(e.target.value); setPicked({}); }} disabled={!isOwner && !!myBranch}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t(locale, "to_branch")}</label>
            <select aria-label={t(locale, "to_branch")} className="input" value={to} onChange={(e) => setTo(e.target.value)}>
              {branches.filter((b) => b.id !== from).map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
            </select>
          </div>
        </div>

        {/* A phone picks an item from a card, not from a five-column table it has to drag. */}
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-xl border border-line p-2 md:hidden">
          {stock.map((b) => (
            <div key={b.batch_id} className="rounded-lg border border-line p-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm">{b.name_ar}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    <span dir="ltr" className="font-mono">{b.batch_no}</span> · {fmtDate(b.expiry_date)}
                  </div>
                </div>
                <div className="shrink-0 text-end text-xs">
                  <div className="font-semibold tabular-nums">{b.qty_on_hand}</div>
                  <div className="text-[11px] text-muted">{t(locale, "stock_left")}</div>
                </div>
              </div>
              <label className="label mt-2 mb-0.5">{t(locale, "quantity")}</label>
              <input className="input py-1 text-end" inputMode="numeric" aria-label={`${t(locale, "quantity")} ${b.name_ar} ${b.batch_no}`} value={picked[b.batch_id] ?? ""}
                     onChange={(e) => setPicked({ ...picked, [b.batch_id]: Math.min(b.qty_on_hand, Math.max(0, Number(e.target.value) || 0)) })} />
            </div>
          ))}
        </div>

        <div className="mt-3 hidden max-h-72 overflow-y-auto rounded-xl border border-line md:block">
          <table className="table">
            <thead><tr><th>{t(locale, "name_ar")}</th><th>{t(locale, "batch_no")}</th><th>{t(locale, "expiry")}</th><th className="text-end">{t(locale, "stock_left")}</th><th className="text-end">{t(locale, "quantity")}</th></tr></thead>
            <tbody>
              {stock.map((b) => (
                <tr key={b.batch_id}>
                  <td>{b.name_ar}</td>
                  <td className="font-mono text-xs">{b.batch_no}</td>
                  <td className="whitespace-nowrap text-xs text-muted">{fmtDate(b.expiry_date)}</td>
                  <td className="text-end tabular-nums">{b.qty_on_hand}</td>
                  <td className="text-end">
                    <input className="input w-20 py-1 text-end" inputMode="numeric" aria-label={`${t(locale, "quantity")} ${b.name_ar} ${b.batch_no}`} value={picked[b.batch_id] ?? ""}
                           onChange={(e) => setPicked({ ...picked, [b.batch_id]: Math.min(b.qty_on_hand, Math.max(0, Number(e.target.value) || 0)) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label className="label">{t(locale, "notes")}</label>
            <input aria-label={t(locale, "notes")} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <button className="btn-primary" onClick={send} disabled={busy}>{t(locale, "send_transfer")}</button>
        </div>
        {msg ? <p className="mt-2 text-sm text-accent">{msg}</p> : null}
      </section>

      {/* The history is a card list on a phone; the table is for a wide screen. */}
      <div className="space-y-2 md:hidden">
        {transfers.map((tr) => (
          <div key={tr.id} className="card press-soft p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1 font-mono text-xs">
                  {tr.number}
                  {tr.notes ? <span className="badge-muted font-sans">{t(locale, "demo_data")}</span> : null}
                </div>
                <div className="mt-1 text-[11px] text-muted">{tr.from_ar} ← {tr.to_ar}</div>
              </div>
              <span className={`shrink-0 ${tr.status === "received" ? "badge-ok" : tr.status === "cancelled" ? "badge-bad" : "badge-warn"}`}>
                {t(locale, `status_${tr.status}` as any)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-muted">{t(locale, "quantity")}: <span className="tabular-nums text-ink">{tr.qty}</span></span>
              {tr.discrepancy ? <span className="text-warn">{t(locale, "discrepancy")}</span> : null}
              {canReceive(tr) ? (
                <button className="btn-ghost btn-sm" onClick={() => openReceive(tr.id)}>{t(locale, "receive_transfer")}</button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <section className="card hidden overflow-x-auto md:block">
        <table className="table min-w-[640px]">
          <thead><tr><th>{t(locale, "invoice")}</th><th>{t(locale, "from_branch")}</th><th>{t(locale, "to_branch")}</th><th className="text-end">{t(locale, "quantity")}</th><th>{t(locale, "status")}</th><th /></tr></thead>
          <tbody>
            {transfers.map((tr) => (
              <tr key={tr.id}>
                <td className="font-mono text-xs">
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {tr.number}
                    {tr.notes ? <span className="badge-muted font-sans">{t(locale, "demo_data")}</span> : null}
                  </span>
                </td>
                <td>{tr.from_ar}</td>
                <td>{tr.to_ar}</td>
                <td className="text-end tabular-nums">{tr.qty}</td>
                <td>
                  <span className={tr.status === "received" ? "badge-ok" : tr.status === "cancelled" ? "badge-bad" : "badge-warn"}>
                    {t(locale, `status_${tr.status}` as any)}
                  </span>
                  {tr.discrepancy ? <span className="ms-1 text-[11px] text-warn">{t(locale, "discrepancy")}</span> : null}
                </td>
                <td className="text-end">
                  {canReceive(tr) ? (
                    <button className="btn-ghost btn-sm" onClick={() => openReceive(tr.id)}>{t(locale, "receive_transfer")}</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {receiving ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-surface p-4 shadow-xl">
            <h3 className="h2 mb-3">{t(locale, "receive_transfer")}</h3>
            <table className="table">
              <thead><tr><th>{t(locale, "name_ar")}</th><th>{t(locale, "batch_no")}</th><th className="text-end">{t(locale, "received_qty")}</th></tr></thead>
              <tbody>
                {receiving.lines.map((l, i) => (
                  <tr key={l.id}>
                    <td>{l.name_ar}</td>
                    <td className="font-mono text-xs">{l.batch_no} <span className="text-muted">{fmtDate(l.expiry_date)}</span></td>
                    <td className="text-end">
                      <input className="input w-20 py-1 text-end" inputMode="numeric" aria-label={`${t(locale, "quantity")} ${l.name_ar ?? ""}`} value={l.input}
                             onChange={(e) => {
                               const next = [...receiving.lines];
                               next[i] = { ...l, input: Math.max(0, Number(e.target.value) || 0) };
                               setReceiving({ ...receiving, lines: next });
                             }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 flex gap-2">
              <button className="btn-primary flex-1" onClick={submitReceive} disabled={busy}>{t(locale, "receive_transfer")}</button>
              <button className="btn-ghost" onClick={() => setReceiving(null)}>{t(locale, "cancel")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
