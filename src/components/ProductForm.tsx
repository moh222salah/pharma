"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { TOP_CATEGORIES, topCategory } from "@/lib/categories";
import { CameraScan } from "./CameraScan";
import { PackReader } from "./PackReader";
import type { PackRead } from "@/lib/pack-parse";
import { scanCheck } from "@/lib/scan";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

const PACK_LABELS: Record<string, { ar: string; en: string }> = {
  name_ar: { ar: "الاسم التجاري", en: "Trade name" },
  name_en: { ar: "الاسم بالإنجليزي", en: "Name in English" },
  form: { ar: "الشكل الدوائي", en: "Form" },
  strength: { ar: "التركيز", en: "Strength" },
  pack_size: { ar: "حجم العلبة", en: "Pack size" },
  registration: { ar: "رقم التسجيل", en: "Registration no." },
  manufacturer: { ar: "الشركة المنتجة", en: "Manufacturer" },
  distributor: { ar: "الموزع", en: "Distributor" },
  indications: { ar: "دواعي الاستعمال", en: "Indications" },
  storage: { ar: "التخزين", en: "Storage" },
};

export function ProductForm({
  locale,
  branches,
  defaultTaxRate = 0,
}: {
  locale: Locale;
  branches: { id: string; name_ar: string; name_en: string }[];
  defaultTaxRate?: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name_ar: "", name_en: "", sku: "", barcode: "", form: "", unit: "",
    tax_rate: String(defaultTaxRate), min_stock: "0", branch_id: branches[0]?.id ?? "", price: "", category: "",
  });
  const [everywhere, setEverywhere] = useState(true);
  /** What the research answered, and which field each answer belongs to. A field that came from a
   *  source says so on its own label: the shop confirms it, it is never saved as if it typed it. */
  const [research, setResearch] = useState<{
    state: "idle" | "loading" | "found" | "none"; barcode?: string;
    fields?: Record<string, { value: string; source: string; url: string }>;
    sources?: { label: string; answered: boolean; url: string }[];
  }>({ state: "idle" });
  const [sourced, setSourced] = useState<Record<string, string>>({});
  /** What the carton itself said, field by field, when the barcode led nowhere. */
  const [pack, setPack] = useState<PackRead | null>(null);

  /** The pack is a source like any other: it fills only the fields the print shows, and every one
   *  it fills is marked on its own label so the shop checks it before the row is saved. */
  function onPackRead(read: PackRead) {
    setPack(read);
    const f = read.fields;
    const category = f.indications?.value ? topCategory(f.indications.value) : "";
    setForm((prev) => ({
      ...prev,
      name_ar: prev.name_ar || f.name_ar?.value || "",
      name_en: prev.name_en || f.name_en?.value || "",
      form: prev.form || f.form?.value || "",
      unit: prev.unit || f.pack_size?.value || "",
      category: prev.category || (category && category !== "عام" ? category : ""),
    }));
    const applied: Record<string, string> = { ...sourced };
    const tag = "من صورة العلبة";
    if (f.name_ar?.value) applied.name_ar = tag;
    if (f.name_en?.value) applied.name_en = tag;
    if (f.form?.value) applied.form = tag;
    if (f.pack_size?.value) applied.unit = tag;
    if (category && category !== "عام") applied.category = tag;
    setSourced(applied);
  }

  const lookup = async (code: string) => {
    setResearch({ state: "loading", barcode: code });
    try {
      const r = await fetch(`/api/products/research?barcode=${encodeURIComponent(code)}`, { cache: "no-store" });
      const data = await r.json().catch(() => ({}));
      const fields: Record<string, { value: string; source: string; url: string }> = data.fields ?? {};
      const keys = Object.keys(fields);
      if (keys.length) {
        // A value is only written where the form can actually hold it: a category outside the shop's
        // own list stays out rather than being saved as a word the shelves never use.
        const category = fields.category && (TOP_CATEGORIES as readonly string[]).includes(fields.category.value)
          ? fields.category.value : "";
        setForm((f) => ({
          ...f,
          name_ar: f.name_ar || fields.name_ar?.value || "",
          name_en: f.name_en || fields.name_en?.value || "",
          category: f.category || category,
          form: f.form || fields.form?.value || "",
        }));
        const applied: Record<string, string> = {};
        const tag = fields.name_ar?.source ?? fields.name_en?.source ?? "";
        if (fields.name_ar?.value) applied.name_ar = fields.name_ar.source;
        if (fields.name_en?.value) applied.name_en = fields.name_en.source;
        if (category) applied.category = tag || fields.category!.source;
        setSourced(applied);
        setResearch({ state: "found", barcode: code, fields, sources: data.sources ?? [] });
      } else {
        setResearch({ state: "none", barcode: code, sources: data.sources ?? [] });
      }
    } catch {
      setResearch({ state: "none", barcode: code, sources: [] });
    }
  };

  // A scanned barcode the catalogue does not know opens this form with the code already in it, so
  // the shop types a name and a price and nothing else. No duplicate row, no invented name.
  useEffect(() => {
    function onScan(e: Event) {
      const detail = (e as CustomEvent<{ barcode?: string; manual?: boolean; suspect?: boolean }>).detail;
      const code = String(detail?.barcode ?? "").trim();
      if (!code) return;
      setManual(detail?.manual === true);
      // The pack was read; the formula is the only thing that doubts it, so the doubt is a note on
      // the form and never a reason to turn the shop away from its own stock.
      setSoftCode(detail?.suspect ? code : null);
      setForm((f) => ({ ...f, barcode: code, sku: f.sku || code }));
      setNote(null);
      setScanned(code);
      setSourced({});
      setOpen(true);
      void lookup(code);
    }
    window.addEventListener("pharma:new-product", onScan as EventListener);
    // A code that came from the cashier's "not found" card arrives in the address, so the form opens
    // with it already filled and the doubt (if any) already noted.
    const fromUrl = new URLSearchParams(window.location.search).get("new");
    if (fromUrl) {
      const code = fromUrl.trim();
      setManual(false);
      setForm((f) => ({ ...f, barcode: code, sku: f.sku || code }));
      setSoftCode(scanCheck(code) === "suspect" ? code : null);
      setSourced({});
      setOpen(true);
      void lookup(code);
    }
    return () => window.removeEventListener("pharma:new-product", onScan as EventListener);
  }, []);
  const [note, setNote] = useState<"saved" | "failed" | null>(null);
  // A code the camera read is proven by its check digit; a code typed by hand is not, and the row
  // says which one it is instead of hiding the difference.
  const [manual, setManual] = useState(false);
  // Set only when a scan opened this form: it is the one case where the code is known and the
  // product is not, so the window says so instead of leaving the shop guessing.
  const [scanned, setScanned] = useState<string | null>(null);
  const [failCode, setFailCode] = useState<"barcode_check_digit" | "barcode_duplicate" | "product_save_failed" | null>(null);
  // The whole catalogue is read once, not asked about per keystroke: a duplicate has to be caught
  // before the row is written, and the check has to cover every branch, not the one on screen.
  const [known, setKnown] = useState<Record<string, string>>({});
  // A code whose check digit does not add up, kept as a visible note rather than a refusal.
  const [softCode, setSoftCode] = useState<string | null>(null);
  const [dup, setDup] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  // A scan is a read, not a guess: the code lands in the same field, loses the "typed by hand" note,
  // and the duplicate check runs on it at once.
  function onScan(code: string, source: "camera" | "manual") {
    const c = String(code ?? "").trim();
    if (!c) return;
    setManual(source === "manual");
    setForm((f) => ({ ...f, barcode: c, sku: f.sku || c }));
    setFailCode(null);
  }

  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d) return;
        const map: Record<string, string> = {};
        for (const row of (d.products ?? []) as any[]) {
          const code = String(row.barcode ?? "").trim();
          if (code) map[code] = row.name_ar || row.name_en || code;
        }
        setKnown(map);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [open]);

  useEffect(() => {
    const code = form.barcode.trim();
    setDup(code && known[code] ? known[code] : null);
  }, [form.barcode, known]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const more = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "more";
    // A duplicate is stopped here as well as on the server: the shop sees the clash before it waits.
    if (dup) { setNote("failed"); setFailCode("barcode_duplicate"); return; }
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name_ar: form.name_ar, name_en: form.name_en, sku: form.sku || undefined,
          barcode: form.barcode, barcode_manual: manual, form: form.form, unit: form.unit,
          tax_rate: Number(form.tax_rate), min_stock: Number(form.min_stock),
          category: form.category || undefined,
          prices: !form.price ? {} : everywhere
            ? Object.fromEntries(branches.map((b) => [b.id, Number(form.price)]))
            : { [form.branch_id]: Number(form.price) },
        }),
      });
      if (res.ok) {
        setOpen(more);
        setNote(more ? "saved" : null);
        setForm({ ...form, name_ar: "", name_en: "", sku: "", barcode: "", price: "" });
        router.refresh();
      } else {
        const body = await res.json().catch(() => null);
        setNote("failed");
        setFailCode(body?.error === "barcode_check_digit" ? "barcode_check_digit"
          : body?.error === "barcode_duplicate" ? "barcode_duplicate" : "product_save_failed");
      }
    } catch {
      setNote("failed");
    } finally {
      setBusy(false);
    }
  }

  const trigger = <button className="btn-primary btn-sm" onClick={() => { setNote(null); setOpen(true); }}>{t(locale, "new_product")}</button>;
  if (!open) return trigger;

  return (
    <>
      {trigger}
      {createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center">
          <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={t(locale, "new_product")}
                onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
                className="flex max-h-[90vh] w-full max-w-2xl animate-pop-in flex-col overflow-hidden rounded-3xl border border-line bg-surface text-ink shadow-pop">
            <div className="flex items-center justify-between border-b border-line p-4">
              <h2 className="text-base font-bold">{t(locale, "new_product")}</h2>
              <button type="button" className="btn-ghost btn-sm min-w-11" onClick={() => setOpen(false)} aria-label={t(locale, "close")}>✕</button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {scanned ? (
                <p className="mb-3 rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-[12px] leading-relaxed text-muted"
                   data-testid="product-scan-note">
                  <span className="font-semibold text-ink" dir="ltr">{scanned}</span>{" — "}
                  {t(locale, "scan_not_in_catalogue")}
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                {research.state !== "idle" ? (
                  <div className="sm:col-span-2" data-testid="research-panel">
                    {research.state === "loading" ? (
                      <div className="tw-research tw-research-busy">
                        <span className="tw-research-dot" aria-hidden />
                        {locale === "ar" ? "بيدوّر على الصنف في المصادر…" : "Looking the pack up in the sources…"}
                      </div>
                    ) : research.state === "found" ? (
                      <div className="tw-research tw-research-found">
                        <b>{locale === "ar" ? "لقيت بيانات من مصدر — راجعها قبل الحفظ" : "Found from a source - review before saving"}</b>
                        <ul>
                          {Object.entries(research.fields ?? {}).filter(([key]) => key !== "image").map(([key, f]) => (
                            <li key={key}>
                              <span>{key === "name_ar" ? t(locale, "name_ar") : key === "name_en" ? t(locale, "name_en") : key === "category" ? t(locale, "category") : key === "brand" ? (locale === "ar" ? "الشركة" : "Brand") : key === "pack_size" ? (locale === "ar" ? "الحجم" : "Pack size") : key === "form" ? (locale === "ar" ? "الشكل" : "Form") : key}</span>
                              <i>{f.value}</i>
                              <a href={f.url} target="_blank" rel="noreferrer noopener">{f.source}</a>
                            </li>
                          ))}
                        </ul>
                        <p className="tw-research-note">
                          {locale === "ar"
                            ? "السعر والمخزون والضريبة أرقامك أنت — مش بتيجي من أي مصدر."
                            : "Price, stock and tax are your own figures - no source supplies them."}
                        </p>
                      </div>
                    ) : (
                      <div className="tw-research tw-research-none">
                        <b>{locale === "ar" ? "مفيش مصدر عرف الباركود ده" : "No source recognised this barcode"}</b>
                        <p className="tw-research-note">
                          {locale === "ar"
                            ? "سألت: " + (research.sources ?? []).map((s) => s.label).join("، ") + ". اكتب الاسم والسعر بنفسك."
                            : "Asked " + (research.sources ?? []).map((s) => s.label).join(", ") + ". Enter the name and the price yourself."}
                        </p>
                      </div>
                    )}
                  </div>
                ) : null}
                <div className="sm:col-span-2" data-testid="pack-reader">
                  <PackReader locale={locale} onRead={onPackRead} />
                  {pack ? (
                    <div className="tw-research tw-research-found mt-2" data-testid="pack-read">
                      <b>{locale === "ar" ? "اللي قرايته من صورة العلبة" : "What the pack photo said"}</b>
                      <ul>
                        {Object.entries(pack.fields).map(([key, f]) => (
                          <li key={key}>
                            <span>{PACK_LABELS[key]?.[locale] ?? key}</span>
                            <i>{f.value}</i>
                            <em>{f.confident ? (locale === "ar" ? "مقروء" : "read") : (locale === "ar" ? "راجعه" : "check it")}</em>
                          </li>
                        ))}
                      </ul>
                      <p className="tw-research-note">
                        {locale === "ar"
                          ? "الصورة مصدرها العلبة نفسها. الخانات اللي مطبعتش على العلبة سابت فاضية — والسعر والمخزون أرقامك أنت."
                          : "The photo's source is the carton itself. Fields the carton does not print stay empty - price and stock are your own figures."}
                      </p>
                    </div>
                  ) : null}
                </div>
                <div><label className="label">{t(locale, "name_ar")}{sourced.name_ar ? <span className="tw-sourced">{sourced.name_ar}</span> : null}</label><input aria-label={t(locale, "name_ar")} className="input" value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} required autoFocus /></div>
                <div><label className="label">{t(locale, "name_en")}{sourced.name_en ? <span className="tw-sourced">{sourced.name_en}</span> : null}</label><input aria-label={t(locale, "name_en")} className="input" value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} dir="ltr" /></div>
                <div><label className="label">{t(locale, "barcode")}</label>
                  <div className="flex gap-2">
                    <input aria-label={t(locale, "barcode")} className="input flex-1" value={form.barcode} onChange={(e) => { setManual(true); setForm({ ...form, barcode: e.target.value }); }} dir="ltr" />
                    <button type="button" onClick={() => setScanOpen(true)} aria-label={t(locale, "scan_with_camera")} title={t(locale, "scan_with_camera")}
                      className="btn btn-ghost shrink-0 px-3" style={{ minHeight: 44 }}>
                      <span aria-hidden="true">▣</span><span className="sr-only">{t(locale, "scan_with_camera")}</span>
                    </button>
                  </div>
                  {dup ? <p className="mt-1 text-[11px] font-medium" style={{ color: "var(--danger)" }}>{t(locale, "barcode_duplicate")} · {dup}</p>
                    : softCode && softCode === form.barcode.trim()
                      ? <p className="mt-1 text-[11px] font-medium text-warn" data-testid="barcode-soft-note">{t(locale, "barcode_soft_note")}</p>
                      : manual && form.barcode ? <p className="mt-1 text-[11px] text-muted">{t(locale, "barcode_typed_note")}</p> : null}
                </div>
                <div><label className="label">{t(locale, "sku")}</label><input aria-label={t(locale, "sku")} className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} dir="ltr" /></div>
                <div><label className="label">{t(locale, "category")}{sourced.category ? <span className="tw-sourced">{sourced.category}</span> : null}</label>
                  <select aria-label={t(locale, "category")} className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option value="">—</option>
                    {TOP_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div><label className="label">{t(locale, "price")}</label><input aria-label={t(locale, "price")} className="input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="decimal" /></div>
                <div><label className="label">{t(locale, "min_stock")}</label><input aria-label={t(locale, "min_stock")} className="input" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} inputMode="numeric" /></div>
                <div><label className="label">{t(locale, "tax_rate")}</label><input aria-label={t(locale, "tax_rate")} className="input" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} inputMode="decimal" /></div>
                <label className="flex min-h-[44px] items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} className="h-5 w-5" />
                  {t(locale, "product_all_prices")}
                </label>
                {everywhere ? null : (
                  <div className="sm:col-span-2"><label className="label">{t(locale, "branch")}</label>
                    <select aria-label={t(locale, "branch")} className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
                      {branches.map((b) => <option key={b.id} value={b.id}>{locale === "ar" ? b.name_ar : b.name_en}</option>)}
                    </select>
                  </div>
                )}
              </div>
              {note ? <p role="status" className={`mt-3 text-sm ${note === "saved" ? "text-success" : "text-danger"}`}>{t(locale, note === "saved" ? "product_saved" : (failCode ?? "product_save_failed"))}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line p-4">
              <button className="btn-primary flex-1" disabled={busy}>{t(locale, "save")}</button>
              <button className="btn-ghost" value="more" disabled={busy}>{t(locale, "product_save_more")}</button>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{t(locale, "cancel")}</button>
            </div>
          </form>
        </div>,
        document.body,
      )}
      {scanOpen ? (
        <CameraScan locale={locale} onClose={() => setScanOpen(false)}
                    onCode={(c, source) => { setScanOpen(false); onScan(c, source); }} />
      ) : null}
    </>
  );
}
