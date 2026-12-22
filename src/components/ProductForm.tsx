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
    generic_name: "", manufacturer: "", category: "", registration_no: "",
    product_type: "human_pharmaceutical", prescription_class: "unknown",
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
          generic_name: form.generic_name, manufacturer: form.manufacturer, category: form.category,
          registration_no: form.registration_no, product_type: form.product_type,
          prescription_class: form.prescription_class,
          tax_rate: Number(form.tax_rate), min_stock: Number(form.min_stock),
          prices: form.branch_id && form.price ? { [form.branch_id]: Number(form.price) } : {},
        }),
      });
      if (res.ok) {
        setOpen(false);
        setForm({ ...form, name_ar: "", name_en: "", sku: "", barcode: "", form: "", unit: "", generic_name: "", manufacturer: "", category: "", registration_no: "", product_type: "human_pharmaceutical", prescription_class: "unknown", tax_rate: "0", min_stock: "0", price: "" });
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
        <div><label className="label">{t(locale, "name_ar")}</label><input className="input" required value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} /></div>
        <div><label className="label">{t(locale, "name_en")}</label><input className="input" value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "sku")}</label><input className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "barcode")}</label><input className="input" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} dir="ltr" /></div>
        <div><label className="label">{t(locale, "form")}</label><input className="input" value={form.form} onChange={(e) => setForm({ ...form, form: e.target.value })} /></div>
        <div><label className="label">{t(locale, "unit")}</label><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
        <div><label className="label">{t(locale, "generic_name")}</label><input className="input" value={form.generic_name} onChange={(e) => setForm({ ...form, generic_name: e.target.value })} /></div>
        <div><label className="label">{t(locale, "manufacturer")}</label><input className="input" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} /></div>
        <div><label className="label">{t(locale, "product_category")}</label><input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
        <div><label className="label">{t(locale, "registration_no")}</label><input className="input" value={form.registration_no} onChange={(e) => setForm({ ...form, registration_no: e.target.value })} /></div>
        <div><label className="label">{t(locale, "product_type")}</label><select className="input" value={form.product_type} onChange={(e) => setForm({ ...form, product_type: e.target.value })}><option value="human_pharmaceutical">{locale === "ar" ? "دواء بشري" : "Human pharmaceutical"}</option><option value="biological">{locale === "ar" ? "مستحضر حيوي" : "Biological"}</option><option value="herbal">{locale === "ar" ? "مستحضر عشبي" : "Herbal"}</option><option value="veterinary">{locale === "ar" ? "بيطري" : "Veterinary"}</option><option value="biocide">{locale === "ar" ? "مبيد / مطهر" : "Biocide"}</option><option value="complementary">{locale === "ar" ? "مستحضر تكميلي" : "Complementary"}</option><option value="cosmetic">{locale === "ar" ? "مستحضر تجميل" : "Cosmetic"}</option><option value="dietary_supplement">{locale === "ar" ? "مكمل غذائي" : "Dietary supplement"}</option><option value="medical_device">{locale === "ar" ? "جهاز طبي" : "Medical device"}</option><option value="other">{locale === "ar" ? "أخرى" : "Other"}</option></select></div>
        <div><label className="label">{t(locale, "prescription_class")}</label><select className="input" value={form.prescription_class} onChange={(e) => setForm({ ...form, prescription_class: e.target.value })}><option value="unknown">{locale === "ar" ? "غير محدد — يحتاج مراجعة" : "Unknown / review"}</option><option value="otc">OTC</option><option value="prescription">{locale === "ar" ? "بوصفة طبية" : "Prescription"}</option><option value="controlled">{locale === "ar" ? "خاضع للرقابة" : "Controlled"}</option><option value="not_applicable">{locale === "ar" ? "لا ينطبق" : "Not applicable"}</option></select></div>
        <div><label className="label">{t(locale, "tax_rate")}</label><input className="input" inputMode="decimal" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} /></div>
        <div><label className="label">{t(locale, "min_stock")}</label><input className="input" inputMode="numeric" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} /></div>
        <div><label className="label">{t(locale, "branch")}</label>
          <select className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
            {branches.map((b) => <option key={b.id} value={b.id}>{locale === "ar" ? b.name_ar : b.name_en}</option>)}
          </select>
        </div>
        <div><label className="label">{t(locale, "price")}</label><input className="input" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
      </div>
      <div className="mt-3 flex gap-2">
        <button className="btn-primary" disabled={busy}>{t(locale, "save")}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t(locale, "cancel")}</button>
      </div>
    </form>
  );
}
