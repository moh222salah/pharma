"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Batch = { batch_id: string; batch_no: string; expiry_date: string; qty_on_hand: number; name_ar: string; name_en: string; sku: string };
type Transfer = { id: string; number: string; status: string; sent_at: string; to_branch: string; from_ar: string; from_en: string; to_ar: string; to_en: string; qty: number; discrepancy: string | null };

export function TransferPanel({
  locale, branches, stock, transfers, defaultFrom, myBranch, isOwner,
}: {
  locale: Locale;
  branches: { id: string; name_ar: string; name_en: string }[];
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

  const canReceive = (tr: Transfer) => tr.status === "sent" && (isOwner || tr.to_branch === myBranch);

  return (
    <div className="space-y-4">
      <section className="card card-pad form-section">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="h2">{t(locale, "new_transfer")}</h2><p className="form-hint">{t(locale, "from_branch")} → {t(locale, "to_branch")}</p></div><span className="badge-muted">{Object.values(picked).filter((qty) => qty > 0).length} {t(locale, "quantity")}</span></div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="label">{t(locale, "from_branch")}</label>
            <select className="input" value={from} onChange={(e) => { setFrom(e.target.value); setPicked({}); }} disabled={!isOwner && !!myBranch}>
              {branches.map((b) => <option key={b.id} value={b.id}>{locale === "ar" ? b.name_ar : b.name_en}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t(locale, "to_branch")}</label>
            <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
              {branches.filter((b) => b.id !== from).map((b) => <option key={b.id} value={b.id}>{locale === "ar" ? b.name_ar : b.name_en}</option>)}
            </select>
          </div>
        </div>

        <div className="table-wrap mt-3 max-h-72 overflow-auto">
          <table className="table min-w-[680px]">
            <thead><tr><th>{t(locale, "name_ar")}</th><th>{t(locale, "batch_no")}</th><th>{t(locale, "expiry")}</th><th className="text-end">{t(locale, "stock_left")}</th><th className="text-end">{t(locale, "quantity")}</th></tr></thead>
            <tbody>
              {stock.map((b) => (
                <tr key={b.batch_id}>
                  <td>{locale === "ar" ? b.name_ar : b.name_en}</td>
                  <td className="font-mono text-xs">{b.batch_no}</td>
                  <td className="text-xs text-ink/60">{b.expiry_date}</td>
                  <td className="text-end tabular-nums">{b.qty_on_hand}</td>
                  <td className="text-end">
                    <input className="input w-20 py-1 text-end" inputMode="numeric" value={picked[b.batch_id] ?? ""}
                           onChange={(e) => setPicked({ ...picked, [b.batch_id]: Math.min(b.qty_on_hand, Math.max(0, Number(e.target.value) || 0)) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {stock.length === 0 ? <p className="muted p-5 text-center">{t(locale, "no_data")}</p> : null}
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label className="label">{t(locale, "return_reason")}</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <button className="btn-primary" onClick={send} disabled={busy}>{t(locale, "send_transfer")}</button>
        </div>
        {msg ? <p className="feedback-banner mt-3 text-sm" role="status" aria-live="polite">{msg}</p> : null}
      </section>

      <section className="card card-pad">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{t(locale, "transfers_title")}</h2><span className="badge-muted">{transfers.length}</span></div>
        {transfers.length ? <div className="table-wrap"><table className="table min-w-[640px]">
          <thead><tr><th>{t(locale, "invoice")}</th><th>{t(locale, "from_branch")}</th><th>{t(locale, "to_branch")}</th><th className="text-end">{t(locale, "quantity")}</th><th>{t(locale, "status")}</th><th /></tr></thead>
          <tbody>
            {transfers.map((tr) => (
              <tr key={tr.id}>
                <td className="font-mono text-xs">{tr.number}</td>
                <td>{locale === "ar" ? tr.from_ar : tr.from_en}</td>
                <td>{locale === "ar" ? tr.to_ar : tr.to_en}</td>
                <td className="text-end tabular-nums">{tr.qty}</td>
                <td>
                  <span className={tr.status === "received" ? "badge-ok" : tr.status === "cancelled" ? "badge-bad" : "badge-warn"}>
                    {t(locale, `status_${tr.status}` as any)}
                  </span>
                  {tr.discrepancy ? <span className="ms-1 text-[11px] text-amber-700">{t(locale, "discrepancy")}</span> : null}
                </td>
                <td className="text-end">
                  {canReceive(tr) ? (
                    <button className="btn-ghost btn-sm" onClick={() => openReceive(tr.id)}>{t(locale, "receive_transfer")}</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div> : <p className="muted py-8 text-center">{t(locale, "no_data")}</p>}
      </section>

      {receiving ? (
        <div className="dialog-backdrop fixed inset-0 z-50 grid place-items-center p-4">
          <div className="dialog-panel w-full max-w-lg p-4 sm:p-5">
            <h3 className="h2 mb-3">{t(locale, "receive_transfer")}</h3>
            <div className="table-wrap"><table className="table min-w-[520px]">
              <thead><tr><th>{t(locale, "name_ar")}</th><th>{t(locale, "batch_no")}</th><th className="text-end">{t(locale, "received_qty")}</th></tr></thead>
              <tbody>
                {receiving.lines.map((l, i) => (
                  <tr key={l.id}>
                    <td>{locale === "ar" ? l.name_ar : l.name_en}</td>
                    <td className="font-mono text-xs">{l.batch_no} <span className="text-ink/40">{l.expiry_date}</span></td>
                    <td className="text-end">
                      <input className="input w-20 py-1 text-end" inputMode="numeric" value={l.input}
                             onChange={(e) => {
                               const next = [...receiving.lines];
                               next[i] = { ...l, input: Math.max(0, Number(e.target.value) || 0) };
                               setReceiving({ ...receiving, lines: next });
                             }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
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
