"use client";

import { useState } from "react";
import { fmtDateTime } from "@/lib/dates";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { egp } from "@/lib/money";
import type { Locale } from "@/lib/types";

type Sale = { id: string; serial_no: number | null; receipt_no?: string | null; total: string; created_at: string; cashier: string | null };
type Line = { id: string; qty: number; refunded_qty: number; unit_price: string; name_snapshot: string };

export function ReturnPanel({ locale, sales }: { locale: Locale; sales: Sale[] }) {
  const router = useRouter();
  const [saleId, setSaleId] = useState(sales[0]?.id ?? "");
  const [lines, setLines] = useState<Line[] | null>(null);
  const [saleRef, setSaleRef] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setMsg(null);
    const res = await fetch(`/api/sales/${saleId}`, { cache: "no-store" });
    if (!res.ok) { setMsg(t(locale, "error_generic")); return; }
    const data = await res.json();
    setLines(data.lines);
    setSaleRef(data.sale?.receipt_no ?? null);
    setQty({});
  }

  async function submit() {
    if (!lines) return;
    const payload = Object.entries(qty).filter(([, q]) => q > 0).map(([sale_line_id, q]) => ({ sale_line_id, qty: q }));
    if (!payload.length) { setMsg(t(locale, "error_generic")); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/returns", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: crypto.randomUUID(), sale_id: saleId, lines: payload, reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setMsg(`✓ ${egp(data.total ?? 0, locale)}`); setLines(null); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  return (
    <div className="card card-pad">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[260px] flex-1">
          <select aria-label={t(locale, "find_sale")} className="input" value={saleId} onChange={(e) => setSaleId(e.target.value)}>
            {sales.map((s) => (
              <option key={s.id} value={s.id}>
                <span dir="ltr" className="font-mono">{s.receipt_no ?? `#${s.serial_no ?? "—"}`}</span> · {fmtDateTime(s.created_at)} · {egp(s.total, locale)}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-ghost" onClick={load}>{t(locale, "show")}</button>
      </div>

      {lines ? (
        <div className="mt-4">
          <div className="mb-2 text-xs text-muted" data-testid="return-sale-reference">{t(locale, "receipt_numbers")}: <b dir="ltr" className="font-mono text-ink">{saleRef ?? "—"}</b></div>
          <table className="table">
            <thead><tr><th>{t(locale, "name_ar")}</th><th className="text-end">{t(locale, "qty")}</th><th className="text-end">{t(locale, "return_qty")}</th></tr></thead>
            <tbody>
              {lines.map((l) => {
                const remaining = l.qty - l.refunded_qty;
                return (
                  <tr key={l.id}>
                    <td>{l.name_snapshot} <span className="text-xs text-muted">{egp(l.unit_price, locale)}</span></td>
                    <td className="text-end tabular-nums">{remaining}</td>
                    <td className="text-end">
                      <input className="input w-20 py-1 text-end" inputMode="numeric" max={remaining} value={qty[l.id] ?? ""}
                             onChange={(e) => setQty({ ...qty, [l.id]: Math.min(remaining, Math.max(0, Number(e.target.value) || 0)) })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <label className="label">{t(locale, "return_reason")}</label>
              <input aria-label={t(locale, "return_reason")} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={submit} disabled={busy}>{t(locale, "confirm_return")}</button>
          </div>
        </div>
      ) : null}
      {msg ? <p className="mt-2 text-sm text-accent">{msg}</p> : null}
    </div>
  );
}
