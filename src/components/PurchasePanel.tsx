"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Supplier = { id: string; name: string };
type Product = { id: string; name_ar: string; name_en: string; sku: string };
type Purchase = { id: string; number: string; invoice_no: string | null; status: string; created_at: string; supplier: string | null; branch_ar: string; branch_en: string; ordered: number; received: number };

export function PurchasePanel({
  locale, suppliers, products, branches, purchases, shortages, defaultBranch, isOwner,
}: {
  locale: Locale;
  suppliers: Supplier[];
  products: Product[];
  branches: { id: string; name_ar: string; name_en: string }[];
  purchases: Purchase[];
  shortages: { name_ar: string; name_en: string; min_stock: number; stock: number }[];
  defaultBranch: string;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [newSupplier, setNewSupplier] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [branch, setBranch] = useState(defaultBranch);
  const [lines, setLines] = useState<{ product_id: string; qty_ordered: number; cost: string }[]>([
    { product_id: products[0]?.id ?? "", qty_ordered: 1, cost: "" },
  ]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receiving, setReceiving] = useState<{ id: string; lines: any[] } | null>(null);

  async function addSupplier() {
    if (!newSupplier.trim()) return;
    const res = await fetch("/api/suppliers", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newSupplier }),
    });
    if (res.ok) {
      const data = await res.json();
      setSupplierId(data.id);
      setNewSupplier("");
      router.refresh();
    }
  }

  async function createOrder() {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/purchases", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: branch, supplier_id: supplierId || null, invoice_no: invoiceNo,
          lines: lines.filter((l) => l.product_id && l.qty_ordered > 0).map((l) => ({
            product_id: l.product_id, qty_ordered: l.qty_ordered, cost: l.cost ? Number(l.cost) : undefined,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setMsg(`${t(locale, "new_purchase")} · ${data.number}`); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  async function openReceive(id: string) {
    const res = await fetch(`/api/purchases/${id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setReceiving({
      id,
      lines: data.lines.map((l: any) => ({
        ...l,
        input: Math.max(0, l.qty_ordered - l.qty_received),
        batch_no: "",
        expiry_date: "",
        cost: l.cost ?? "",
      })),
    });
  }

  async function submitReceive() {
    if (!receiving) return;
    setBusy(true);
    try {
      const payload = receiving.lines
        .filter((l) => l.input > 0 && l.batch_no && l.expiry_date)
        .map((l) => ({ line_id: l.id, qty: l.input, batch_no: l.batch_no, expiry_date: l.expiry_date, cost: l.cost === "" ? undefined : Number(l.cost) }));
      if (!payload.length) { setMsg(t(locale, "batch_no") + " / " + t(locale, "expiry_date")); setBusy(false); return; }
      const res = await fetch(`/api/purchases/${receiving.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "receive", invoice_no: invoiceNo || undefined, lines: payload }),
      });
      if (res.ok) { setMsg(t(locale, "receive_now") + " ✓"); setReceiving(null); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <section className="card card-pad form-section">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="h2">{t(locale, "new_purchase")}</h2><p className="form-hint">{t(locale, "supplier")} · {t(locale, "invoice_no")} · {t(locale, "order_qty")}</p></div>
          <span className="badge-muted">{lines.length} {t(locale, "add_line")}</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <label className="label">{t(locale, "supplier")}</label>
            <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">—</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t(locale, "new_supplier")}</label>
            <div className="flex gap-1">
              <input className="input" value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)} />
              <button type="button" className="btn-ghost btn-sm" onClick={addSupplier} disabled={!newSupplier.trim() || busy} aria-label={t(locale, "new_supplier")}>+</button>
            </div>
          </div>
          <div>
            <label className="label">{t(locale, "invoice_no")}</label>
            <input className="input" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} dir="ltr" />
          </div>
          {isOwner ? (
            <div>
              <label className="label">{t(locale, "branch")}</label>
              <select className="input" value={branch} onChange={(e) => setBranch(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{locale === "ar" ? b.name_ar : b.name_en}</option>)}
              </select>
            </div>
          ) : null}
        </div>

        <div className="mt-3 space-y-2">
          {lines.map((line, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
              <select className="input" value={line.product_id}
                      onChange={(e) => { const next = [...lines]; next[i] = { ...line, product_id: e.target.value }; setLines(next); }}>
                {products.map((p) => <option key={p.id} value={p.id}>{locale === "ar" ? p.name_ar : p.name_en}</option>)}
              </select>
              <input className="input" inputMode="numeric" value={line.qty_ordered} aria-label={t(locale, "order_qty")}
                     onChange={(e) => { const next = [...lines]; next[i] = { ...line, qty_ordered: Math.max(1, Number(e.target.value) || 1) }; setLines(next); }} />
              <input className="input" inputMode="decimal" placeholder={t(locale, "cost")} value={line.cost}
                     onChange={(e) => { const next = [...lines]; next[i] = { ...line, cost: e.target.value }; setLines(next); }} />
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setLines([...lines, { product_id: products[0]?.id ?? "", qty_ordered: 1, cost: "" }])}>
              + {t(locale, "add_line")}
            </button>
            <button className="btn-primary" onClick={createOrder} disabled={busy}>{t(locale, "new_purchase")}</button>
          </div>
        </div>
        {msg ? <p className="feedback-banner mt-3 text-sm" role="status" aria-live="polite">{msg}</p> : null}
      </section>

      {shortages.length ? (
        <section className="card card-pad">
          <h2 className="h2 mb-2">{t(locale, "low_stock_list")}</h2>
          <ul className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {shortages.map((s, i) => (
              <li key={i} className="flex justify-between gap-2"><span className="truncate">{locale === "ar" ? s.name_ar : s.name_en}</span><span className="tabular-nums text-red-600">{s.stock}/{s.min_stock}</span></li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card card-pad">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{t(locale, "invoice")}</h2><span className="badge-muted">{purchases.length}</span></div>
        {purchases.length ? <div className="table-wrap"><table className="table min-w-[720px]">
          <thead><tr><th>{t(locale, "invoice")}</th><th>{t(locale, "supplier")}</th><th>{t(locale, "branch")}</th><th className="text-end">{t(locale, "order_qty")}</th><th className="text-end">{t(locale, "received_qty")}</th><th>{t(locale, "status")}</th><th /></tr></thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-xs">{p.number}</td>
                <td>{p.supplier ?? "—"}</td>
                <td className="text-ink/60">{locale === "ar" ? p.branch_ar : p.branch_en}</td>
                <td className="text-end tabular-nums">{p.ordered}</td>
                <td className="text-end tabular-nums">{p.received}</td>
                <td>
                  <span className={p.status === "received" ? "badge-ok" : p.status === "partial" ? "badge-warn" : "badge-muted"}>
                    {t(locale, `status_${p.status}` as any)}
                  </span>
                </td>
                <td className="text-end">
                  {p.status !== "received" && p.status !== "cancelled" ? (
                    <button className="btn-ghost btn-sm" onClick={() => openReceive(p.id)}>{t(locale, "receive_now")}</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div> : <p className="muted py-8 text-center">{t(locale, "no_data")}</p>}
      </section>

      {receiving ? (
        <div className="dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
          <div className="dialog-panel w-full max-w-2xl p-4 sm:p-5">
            <h3 className="h2 mb-3">{t(locale, "receive_now")}</h3>
            <div className="table-wrap"><table className="table min-w-[620px]">
              <thead><tr><th>{t(locale, "name_ar")}</th><th>{t(locale, "batch_no")}</th><th>{t(locale, "expiry_date")}</th><th className="text-end">{t(locale, "received_qty")}</th></tr></thead>
              <tbody>
                {receiving.lines.map((l, i) => (
                  <tr key={l.id}>
                    <td>{locale === "ar" ? l.name_ar : l.name_en}</td>
                    <td><input className="input w-28 py-1" value={l.batch_no} dir="ltr"
                               onChange={(e) => { const n = [...receiving.lines]; n[i] = { ...l, batch_no: e.target.value }; setReceiving({ ...receiving, lines: n }); }} /></td>
                    <td><input className="input w-36 py-1" type="date" value={l.expiry_date}
                               onChange={(e) => { const n = [...receiving.lines]; n[i] = { ...l, expiry_date: e.target.value }; setReceiving({ ...receiving, lines: n }); }} /></td>
                    <td className="text-end"><input className="input w-20 py-1 text-end" inputMode="numeric" value={l.input}
                               onChange={(e) => { const n = [...receiving.lines]; n[i] = { ...l, input: Math.max(0, Number(e.target.value) || 0) }; setReceiving({ ...receiving, lines: n }); }} /></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div className="mt-3 flex gap-2">
              <button className="btn-primary flex-1" onClick={submitReceive} disabled={busy}>{t(locale, "receive_now")}</button>
              <button className="btn-ghost" onClick={() => setReceiving(null)}>{t(locale, "cancel")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
