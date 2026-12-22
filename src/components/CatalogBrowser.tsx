"use client";

import { useState } from "react";
import type { Locale } from "@/lib/types";

type CatalogItem = {
  source_id: number;
  name_ar: string;
  name_en: string;
  active_ingredients: string | null;
  manufacturer: string | null;
  barcode: string | null;
  barcode_valid: boolean;
  pack_units: string | null;
  source_category: string;
  regulatory_status: string;
  already_added: boolean;
};

export function CatalogBrowser({
  locale, categories, initialItems, total, canImport,
}: {
  locale: Locale;
  categories: string[];
  initialItems: CatalogItem[];
  total: number;
  canImport: boolean;
}) {
  const ar = locale === "ar";
  const [items, setItems] = useState(initialItems);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [resultCount, setResultCount] = useState(total);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  async function search(event?: React.FormEvent, nextPage = 1) {
    event?.preventDefault();
    setLoading(true);
    setNotice("");
    try {
      const params = new URLSearchParams({ page: String(nextPage) });
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      const response = await fetch(`/api/catalog?${params.toString()}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "catalog_search_failed");
      setItems(data.items ?? []);
      setResultCount(data.total ?? 0);
      setPage(nextPage);
    } catch {
      setNotice(ar ? "تعذر تحميل نتائج البحث. حاول مرة أخرى." : "Could not load catalogue results. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function addToProducts(item: CatalogItem) {
    setImporting(item.source_id);
    setNotice("");
    try {
      const response = await fetch("/api/catalog/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source_id: item.source_id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "catalog_import_failed");
      setItems((current) => current.map((row) => row.source_id === item.source_id ? { ...row, already_added: true } : row));
      setNotice(data.already_exists
        ? (ar ? "هذا الصنف موجود بالفعل في سجل الأصناف." : "This item already exists in the product register.")
        : (ar ? "أُضيف الصنف كسجل موقوف لحين مراجعة الصيدلي والتحقق من تسجيله." : "Added as a disabled product pending pharmacist review and registration verification."));
    } catch {
      setNotice(ar ? "تعذرت إضافة الصنف. تحقق من الصلاحيات وحاول مرة أخرى." : "Could not add the item. Check permissions and try again.");
    } finally {
      setImporting(null);
    }
  }

  const maxPage = Math.max(1, Math.ceil(resultCount / 30));

  return (
    <section className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card card-pad">
          <div className="text-xs" style={{ color: "var(--muted)" }}>{ar ? "سجلات مرجعية" : "Reference records"}</div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums">{total.toLocaleString(ar ? "ar-EG" : "en-US")}</div>
        </div>
        <div className="card card-pad">
          <div className="text-xs" style={{ color: "var(--muted)" }}>{ar ? "مصدر البيانات" : "Dataset source"}</div>
          <div className="mt-2 text-sm font-bold">eg-drugs · CC BY 4.0</div>
        </div>
        <div className="card card-pad">
          <div className="text-xs" style={{ color: "var(--muted)" }}>{ar ? "حالة الاعتماد" : "Regulatory status"}</div>
          <div className="mt-2 text-sm font-bold text-amber-600">{ar ? "مرجعي — يحتاج تحققًا" : "Reference — verification required"}</div>
        </div>
      </div>

      <div className="card card-pad space-y-3">
        <form onSubmit={(event) => search(event, 1)} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(190px,260px)_auto]">
          <input className="input" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={ar ? "ابحث بالاسم أو المادة الفعالة أو الشركة أو الباركود" : "Search name, ingredient, company or barcode"}
            aria-label={ar ? "بحث في دليل الأصناف" : "Search pharmacy catalogue"} />
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)} aria-label={ar ? "تصنيف الصنف" : "Product category"}>
            <option value="">{ar ? "كل التصنيفات" : "All categories"}</option>
            {categories.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <button className="btn-primary" type="submit" disabled={loading}>{loading ? (ar ? "جارٍ البحث…" : "Searching…") : (ar ? "بحث" : "Search")}</button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--muted)" }}>
          <span>{ar ? `عدد النتائج: ${resultCount.toLocaleString("ar-EG")}` : `${resultCount.toLocaleString("en-US")} results`}</span>
          <span>{ar ? "الاسم والمادة الفعالة والشركة والباركود" : "Names, ingredients, manufacturers and barcode"}</span>
        </div>
      </div>

      {notice ? <p className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "var(--line)", background: "var(--surface)", color: "var(--ink)" }} role="status">{notice}</p> : null}

      <div className="card overflow-hidden">
        <div className="table-wrap">
          <table className="table min-w-[900px]">
            <thead><tr>
              <th>{ar ? "الصنف التجاري" : "Trade product"}</th>
              <th>{ar ? "المادة / المكونات الفعالة" : "Active ingredient(s)"}</th>
              <th>{ar ? "الشركة" : "Company"}</th>
              <th>{ar ? "التصنيف" : "Category"}</th>
              <th>{ar ? "الباركود" : "Barcode"}</th>
              <th>{ar ? "إجراء" : "Action"}</th>
            </tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.source_id}>
                  <td>
                    <div className="font-semibold">{ar ? item.name_ar : item.name_en}</div>
                    <div className="mt-1 text-xs" style={{ color: "var(--muted)" }}>{ar ? item.name_en : item.name_ar}</div>
                    {item.pack_units ? <div className="mt-1 text-[10px]" style={{ color: "var(--muted)" }}>{ar ? "وحدات العبوة" : "Pack units"}: {item.pack_units}</div> : null}
                  </td>
                  <td className="max-w-64 whitespace-normal text-xs">{item.active_ingredients || "—"}</td>
                  <td className="max-w-48 whitespace-normal text-xs">{item.manufacturer || "—"}</td>
                  <td><span className="badge-muted">{item.source_category}</span><div className="mt-1 text-[10px] text-amber-600">{ar ? "غير متحقق تنظيميًا" : "Unverified"}</div></td>
                  <td className="font-mono text-xs" dir="ltr">{item.barcode || "—"}{item.barcode && !item.barcode_valid ? <span className="block text-[10px] text-amber-600">{ar ? "غير مؤكد" : "Unverified"}</span> : null}</td>
                  <td>
                    {item.already_added
                      ? <span className="badge-muted">{ar ? "مضاف" : "Added"}</span>
                      : canImport
                        ? <button type="button" className="btn-ghost btn-sm" disabled={importing === item.source_id} onClick={() => addToProducts(item)}>
                            {importing === item.source_id ? (ar ? "جارٍ الإضافة…" : "Adding…") : (ar ? "إضافة موقوفة" : "Add disabled")}
                          </button>
                        : <span className="text-xs" style={{ color: "var(--muted)" }}>—</span>}
                  </td>
                </tr>
              ))}
              {!items.length ? <tr><td colSpan={6} className="py-10 text-center text-sm" style={{ color: "var(--muted)" }}>{ar ? "لا توجد نتائج مطابقة" : "No matching results"}</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3" style={{ borderColor: "var(--line)" }}>
          <button className="btn-ghost btn-sm" type="button" disabled={loading || page <= 1} onClick={() => search(undefined, page - 1)}>{ar ? "السابق" : "Previous"}</button>
          <span className="text-xs tabular-nums" style={{ color: "var(--muted)" }}>{page} / {maxPage}</span>
          <button className="btn-ghost btn-sm" type="button" disabled={loading || page >= maxPage} onClick={() => search(undefined, page + 1)}>{ar ? "التالي" : "Next"}</button>
        </div>
      </div>
      <p className="text-xs leading-6" style={{ color: "var(--muted)" }}>
        {ar
          ? "تنبيه: هذا فهرس تجاري مرجعي وليس بديلًا عن قاعدة هيئة الدواء المصرية. لا تُنقل الأسعار أو دواعي الاستعمال إلى الكاشير. الأصناف المستوردة تُنشأ موقوفة، بلا سعر أو مخزون أو تشغيلات، ولا تُباع قبل مراجعة الصيدلي والتحقق من التسجيل والعبوة والتسعير."
          : "Notice: This is a commercial reference index, not a substitute for the Egyptian Drug Authority database. Prices and indications are not used at the till. Imported records are disabled and have no price, stock or batches until a pharmacist verifies registration, pack and current pricing."}
      </p>
    </section>
  );
}
