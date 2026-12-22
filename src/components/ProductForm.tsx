"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function ProductForm({
  locale,
  branches,
}: {
  locale: Locale;
  branches: { id: string; name_ar: string; name_en: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name_ar: "", name_en: "", sku: "", barcode: "", form: "", unit: "",
    tax_rate: "0", min_stock: "0", branch_id: branches[0]?.id ?? "", price: "",
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name_ar: form.name_ar, name_en: form.name_en, sku: form.sku || undefined,
          barcode: form.barcode, form: form.form, unit: form.unit,
          tax_rate: Number(form.tax_rate), min_stock: Number(form.min_stock),
          prices: form.branch_id && form.price ? { [form.branch_id]: Number(form.price) } : {},
        }),
      });
      if (res.ok) {
        setOpen(false);
        setForm({ ...form, name_ar: "", name_en: "", sku: "", barcode: "", price: "" });
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>+ {t(locale, "new_product")}</button>;

  return (
    <form onSubmit={submit} className="card card-pad w-full max-w-2xl">
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label">{t(locale, "name_ar")}</label><input aria-label={t(locale, "name_ar")} className="input" required value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} /></div>
        <div><label className="label">{t(locale, "name_en")}</label><input aria-label={t(locale, "name_en")} className="input" value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "sku")}</label><input aria-label={t(locale, "sku")} className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "barcode")}</label><input aria-label={t(locale, "barcode")} className="input" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "tax_rate")}</label><input aria-label={t(locale, "tax_rate")} className="input" inputMode="decimal" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} /></div>
        <div><label className="label">{t(locale, "min_stock")}</label><input aria-label={t(locale, "min_stock")} className="input" inputMode="numeric" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} /></div>
        <div><label className="label">{t(locale, "branch")}</label>
          <select aria-label={t(locale, "branch")} className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
        </div>
        <div><label className="label">{t(locale, "price")}</label><input aria-label={t(locale, "price")} className="input" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn-primary" disabled={busy}>{t(locale, "save")}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t(locale, "cancel")}</button>
      </div>
    </form>
  );
}
