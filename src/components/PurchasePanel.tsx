"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Supplier = { id: string; name: string };
type Product = { id: string; name_ar: string; sku: string };
type Purchase = { id: string; number: string; invoice_no: string | null; status: string; created_at: string; supplier: string | null; branch_ar: string; ordered: number; received: number; notes?: string | null };

export function PurchasePanel({
  locale, suppliers, products, branches, purchases, shortages, defaultBranch, isOwner, canManage = true,
}: {
  locale: Locale;
  suppliers: Supplier[];
  products: Product[];
  branches: { id: string; name_ar: string }[];
  purchases: Purchase[];
  shortages: { name_ar: string; min_stock: number; stock: number }[];
  defaultBranch: string;
  isOwner: boolean;
  /** False for a role that may raise a request but not turn one into an order or receive it. */
  canManage?: boolean;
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
      <section className="card card-pad">
        <h2 className="h2 mb-3">{t(locale, "new_purchase")}</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">{t(locale, "supplier")}</label>
            <select aria-label={t(locale, "supplier")} className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">—</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t(locale, "new_supplier")}</label>
            <div className="flex gap-1">
              <input aria-label={t(locale, "new_supplier")} className="input" value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)} />
              <button type="button" className="btn-ghost btn-sm min-h-11 whitespace-nowrap" onClick={addSupplier}>{t(locale, "add_supplier")}</button>
            </div>
          </div>
          <div>
            <label className="label">{t(locale, "invoice_no")}</label>
            <input aria-label={t(locale, "invoice_no")} className="input" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} dir="ltr" />
          </div>
          {isOwner ? (
            <div>
              <label className="label">{t(locale, "branch")}</label>
              <select aria-label={t(locale, "branch")} className="input" value={branch} onChange={(e) => setBranch(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
              </select>
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
          <h3 className="text-sm font-semibold">{t(locale, "products_title")}</h3>
          <span className="text-xs tabular-nums text-muted">{lines.length}</span>
        </div>
        <div className="mt-2 space-y-2">
          {lines.map((line, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
              <select aria-label={t(locale, "products_title")} className="input" value={line.product_id}
                      onChange={(e) => { const next = [...lines]; next[i] = { ...line, product_id: e.target.value }; setLines(next); }}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
              </select>
              <input className="input" inputMode="numeric" value={line.qty_ordered} aria-label={t(locale, "order_qty")}
                     onChange={(e) => { const next = [...lines]; next[i] = { ...line, qty_ordered: Math.max(1, Number(e.target.value) || 1) }; setLines(next); }} />
              <input className="input" inputMode="decimal" aria-label={t(locale, "cost")} placeholder={t(locale, "cost")} value={line.cost}
                     onChange={(e) => { const next = [...lines]; next[i] = { ...line, cost: e.target.value }; setLines(next); }} />
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost btn-sm min-w-11" onClick={() => setLines([...lines, { product_id: products[0]?.id ?? "", qty_ordered: 1, cost: "" }])}>
              + {t(locale, "add_line")}
            </button>
            <button className="btn-primary" onClick={createOrder} disabled={busy} data-testid="purchase-create">{t(locale, canManage ? "new_purchase" : "request_purchase")}</button>
          </div>
        </div>
        {msg ? <p className="mt-2 text-sm text-accent">{msg}</p> : null}
      </section>

      {shortages.length ? (
        <section className="card card-pad">
          <h2 className="h2 mb-2">{t(locale, "low_stock_list")}</h2>
          <ul className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {shortages.map((s, i) => (
              <li key={i} className="flex justify-between gap-2"><span className="truncate">{s.name_ar}</span><span className="tabular-nums text-danger">{s.stock}/{s.min_stock}</span></li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* A phone reads an order as a card; the seven-column table is for a wide screen. */}
      {purchases.length ? (
        <div className="space-y-2 md:hidden" data-list="purchases">
          {purchases.map((p) => (
            <div key={p.id} className="card press-soft p-3" data-row>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs">{p.number}</div>
                  <div className="mt-0.5 truncate text-sm font-medium">{p.supplier ?? "—"}</div>
                  <div className="mt-0.5 text-[11px] text-muted">{p.branch_ar}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className={p.status === "received" ? "badge-ok" : p.status === "partial" ? "badge-warn" : "badge-muted"}>
                    {t(locale, `status_${p.status}` as any)}
                  </span>
                  {p.notes ? <span className="badge-muted">{t(locale, "demo_data")}</span> : null}
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 text-xs">
                <div><div className="text-muted">{t(locale, "order_qty")}</div><div className="font-semibold tabular-nums">{p.ordered}</div></div>
                <div><div className="text-muted">{t(locale, "received_qty")}</div><div className="font-semibold tabular-nums">{p.received}</div></div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <section className="card hidden overflow-x-auto md:block">
        {!purchases.length ? (
          <div className="p-6">
            <div className="animate-fade-up rounded-xl border border-dashed border-line px-4 py-10 text-center">
              <span className="empty-icon" aria-hidden>
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16l-1.5 12h-13z M4 7l2-3h12l2 3 M9 11v4 M15 11v4" />
                </svg>
              </span>
              <div className="text-sm text-muted">{t(locale, "no_purchases")}</div>
            </div>
          </div>
        ) : null}
        <table className="table min-w-[720px]">
          <thead><tr><th>{t(locale, "invoice")}</th><th>{t(locale, "supplier")}</th><th>{t(locale, "branch")}</th><th className="text-end">{t(locale, "order_qty")}</th><th className="text-end">{t(locale, "received_qty")}</th><th>{t(locale, "status")}</th><th>{t(locale, "action")}</th></tr></thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-xs">
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {p.number}
                    {p.notes ? <span className="badge-muted font-sans">{t(locale, "demo_data")}</span> : null}
                  </span>
                </td>
                <td>{p.supplier ?? "—"}</td>
                <td className="text-muted">{p.branch_ar}</td>
                <td className="text-end tabular-nums">{p.ordered}</td>
                <td className="text-end tabular-nums">{p.received}</td>
                <td>
                  <span className={p.status === "received" ? "badge-ok" : p.status === "partial" ? "badge-warn" : "badge-muted"}>
                    {t(locale, `status_${p.status}` as any)}
                  </span>
                </td>
                <td className="text-end">
                  {canManage && p.status !== "received" && p.status !== "cancelled" ? (
                    <button className="btn-ghost btn-sm min-w-11" onClick={() => openReceive(p.id)}>{t(locale, "receive_now")}</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {receiving ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/45 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-surface p-4 shadow-xl">
            <h3 className="h2 mb-3">{t(locale, "receive_now")}</h3>
            <table className="table">
              <thead><tr><th>{t(locale, "name_ar")}</th><th>{t(locale, "batch_no")}</th><th>{t(locale, "expiry_date")}</th><th className="text-end">{t(locale, "received_qty")}</th></tr></thead>
              <tbody>
                {receiving.lines.map((l, i) => (
                  <tr key={l.id}>
                    <td>{l.name_ar}</td>
                    <td><input className="input w-28 py-1" aria-label={t(locale, "batch_no")} value={l.batch_no} dir="ltr"
                               onChange={(e) => { const n = [...receiving.lines]; n[i] = { ...l, batch_no: e.target.value }; setReceiving({ ...receiving, lines: n }); }} /></td>
                    <td><input className="input w-36 py-1" type="date" value={l.expiry_date}
                               onChange={(e) => { const n = [...receiving.lines]; n[i] = { ...l, expiry_date: e.target.value }; setReceiving({ ...receiving, lines: n }); }} /></td>
                    <td className="text-end"><input className="input w-20 py-1 text-end" inputMode="numeric" value={l.input}
                               onChange={(e) => { const n = [...receiving.lines]; n[i] = { ...l, input: Math.max(0, Number(e.target.value) || 0) }; setReceiving({ ...receiving, lines: n }); }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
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
