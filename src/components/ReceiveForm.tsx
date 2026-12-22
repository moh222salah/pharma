"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function ReceiveForm({
  locale, products, branches, defaultBranch,
}: {
  locale: Locale;
  products: { id: string; name_ar: string }[];
  branches: { id: string; name_ar: string }[];
  defaultBranch?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    product_id: products[0]?.id ?? "", branch_id: defaultBranch ?? branches[0]?.id ?? "",
    batch_no: "", expiry_date: "", qty: "", cost: "", supplier: "",
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/stock", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, qty: Number(form.qty), cost: form.cost ? Number(form.cost) : undefined }),
      });
      if (res.ok) {
        setMsg("✓");
        setForm({ ...form, batch_no: "", qty: "", cost: "" });
        router.refresh();
      } else setMsg(t(locale, "error_generic"));
    } catch { setMsg(t(locale, "error_generic")); } finally { setBusy(false); }
  }

  if (!open) return <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>+ {t(locale, "receive_stock")}</button>;

  return (
    <form onSubmit={submit} className="card card-pad w-full max-w-2xl">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">{t(locale, "name_ar")}</label>
          <select aria-label={t(locale, "name_ar")} className="input" value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })}>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t(locale, "branch")}</label>
          <select aria-label={t(locale, "branch")} className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
        </div>
        <div><label className="label">{t(locale, "batch_no")}</label><input aria-label={t(locale, "batch_no")} className="input" required value={form.batch_no} onChange={(e) => setForm({ ...form, batch_no: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "expiry_date")}</label><input aria-label={t(locale, "expiry_date")} className="input" type="date" required value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></div>
        <div><label className="label">{t(locale, "quantity")}</label><input aria-label={t(locale, "quantity")} className="input" inputMode="numeric" required value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></div>
        <div><label className="label">{t(locale, "cost")}</label><input aria-label={t(locale, "cost")} className="input" inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></div>
        <div><label className="label">{t(locale, "supplier")}</label><input aria-label={t(locale, "supplier")} className="input" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button className="btn-primary" disabled={busy}>{t(locale, "save")}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t(locale, "cancel")}</button>
        {msg ? <span className="text-sm text-accent">{msg}</span> : null}
      </div>
    </form>
  );
}
