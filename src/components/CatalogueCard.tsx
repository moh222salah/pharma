"use client";

/* One card, two modes. The cashier's card sells; this one manages. Same frame and same name position,
   so the two screens read as one product — what changes is the foot of the card and the two facts a
   catalogue needs. Editing happens inside the card as an overlay, so the grid never reflows and the
   page never jumps: the panel opens over the card, saves, and the card is updated in place. */
import { useState } from "react";
import { FormArt } from "./FormArt";
import { splitName } from "@/lib/names";
import { t, type Locale } from "@/lib/i18n";
import { egp, num } from "@/lib/money";

export type CatalogueRow = {
  id: string; sku: string; name_ar: string; name_en: string; category: string | null;
  price: string | null; catalogue_status?: string; market_price?: string | null; market_price_seen_on?: string | null; stock_total: number; min_stock: number; active: boolean; cost: string | null; sort_order?: number | null; expiry_days?: number | null;
};

export function CatalogueCard({ p, locale, canWrite, priceText, branchId }: { p: CatalogueRow; locale: Locale; canWrite: boolean; priceText: string; branchId: string | null }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(p.active);
  const [category, setCategory] = useState(p.category ?? "");
  const [minStock, setMinStock] = useState(String(p.min_stock));
  const [shelfOrder, setShelfOrder] = useState(p.sort_order == null ? "" : String(p.sort_order));
  const [savedShelf, setSavedShelf] = useState(p.sort_order == null ? "" : String(p.sort_order));
  const [savedCategory, setSavedCategory] = useState(p.category ?? "");
  const [savedMin, setSavedMin] = useState(p.min_stock);
  const [price, setPrice] = useState(p.price ?? "");
  const [savedPrice, setSavedPrice] = useState(p.price ?? "");
  const [note, setNote] = useState<"saved" | "failed" | null>(null);

  const nm = splitName(locale === "ar" ? p.name_ar : p.name_en).primary.replace(/[\s.]+$/, "");
  const latin = /[A-Za-z]/.test(nm) && !/[\u0600-\u06FF]/.test(nm);
  const low = Number(p.stock_total) <= savedMin;
  const out = Number(p.stock_total) <= 0;

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setNote(null);
    try {
      const res = await fetch("/api/products", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: p.id, ...body }) });
      if (!res.ok) throw new Error();
      setNote("saved");
      setTimeout(() => setNote(null), 1600);
      return true;
    } catch { setNote("failed"); return false; } finally { setBusy(false); }
  }

  async function save() {
    const body: Record<string, unknown> = { category, min_stock: Number(minStock), sort_order: shelfOrder === "" ? null : Number(shelfOrder) };
    if (price && branchId) body.prices = { [branchId]: Number(price) };
    const ok = await patch(body);
    if (ok) { setSavedCategory(category); setSavedMin(Number(minStock)); setSavedPrice(price); setSavedShelf(shelfOrder); setEditing(false); }
  }

  async function verifyCandidate() {
    const ok = await patch({ catalogue_status: "verified", active: true });
    if (ok) setActive(true);
  }

  async function toggleActive() {
    const next = !active;
    setActive(next);
    const ok = await patch({ active: next });
    if (!ok) setActive(!next);
  }

  return (
    <div className="pos-card cat-card" data-row data-testid={`catalogue-card-${p.sku}`}>
      {canWrite && p.catalogue_status !== "candidate" ? (
        <button
          type="button" onClick={toggleActive} disabled={busy} aria-pressed={active}
          aria-label={active ? t(locale, "ready_off") : t(locale, "ready_on")}
          title={active ? t(locale, "ready_off") : t(locale, "ready_on")}
          data-testid={`catalogue-ready-${p.sku}`}
          className={`pos-ready ${active ? "is-on" : ""}`}
        >
          <span aria-hidden>{active ? "✓" : "○"}</span>
        </button>
      ) : null}

      {p.catalogue_status === "candidate" ? <span className="mx-1 mt-1 inline-flex rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-700">{locale === "ar" ? "صنف مرشح — يحتاج مراجعة" : "Candidate — review required"}</span> : null}
      <span className="pos-art" data-form-cover>
        <FormArt names={[p.name_ar, p.name_en, savedCategory]} />
      </span>

      <span className="mt-1.5 block min-h-[34px] w-full min-w-0 px-1">
        <span dir={latin ? "ltr" : undefined} className="line-clamp-2 min-w-0 text-[13.5px] font-bold leading-[1.35] text-ink">{nm}</span>
      </span>
      <span className="pos-row">
        <span className="pos-type" title={savedCategory}>{savedCategory || "—"}</span>
        <span className="pos-code-inline">{p.sku}</span>
      </span>

      <span className="mt-1 flex w-full min-w-0 flex-wrap items-center gap-1 px-1">
        <span className={`pos-chip-stock ${out ? "is-out" : low ? "is-near" : "is-quiet"}`} data-testid={`catalogue-stock-${p.sku}`}>
          {out ? t(locale, "out_of_stock") : `${t(locale, "available_short")} ${num(p.stock_total, locale)}`}
        </span>
        {p.expiry_days != null ? (
          <span className="pos-chip-stock is-expiry" data-testid={`catalogue-expiry-${p.sku}`}>
            {p.expiry_days < 0 ? t(locale, "expired_batch")
              : p.expiry_days === 0 ? t(locale, "expires_today")
              : `${t(locale, "expires_in")} ${num(p.expiry_days, locale)} ${t(locale, "day_unit")}`}
          </span>
        ) : null}
        <span className="text-[11px] text-muted">{t(locale, "min_stock")} {num(savedMin, locale)}</span>
        {p.cost && Number(p.cost) > 0 ? <span className="text-[11px] text-muted">· {t(locale, "cost")} {egp(p.cost, locale)}</span> : null}
      </span>

      <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-1 px-1 pt-1.5">
        <span className="pos-price">{savedPrice ? egp(savedPrice, locale) : priceText}</span>
        {p.market_price && Number(p.market_price) > 0 ? <span className="w-full text-[10px] text-muted">{locale === "ar" ? "سعر سوق مرجعي" : "Market reference"}: {egp(p.market_price, locale)} · {p.market_price_seen_on ?? ""}</span> : null}
        {active ? null : <span className="text-[11px] font-semibold text-muted">{t(locale, "inactive")}</span>}
      </span>

      <span className="mt-1 flex w-full items-center gap-1 px-1">
        {p.catalogue_status === "candidate" && canWrite ? <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={verifyCandidate}>{locale === "ar" ? "تحقق واعتماد" : "Verify & approve"}</button> : null}
        <button type="button" className="btn-ghost btn-sm" disabled={!canWrite || p.catalogue_status === "candidate"} onClick={() => setEditing(true)} data-testid={`catalogue-edit-${p.sku}`}>
          {t(locale, "edit")}
        </button>
        <a className="btn-ghost btn-sm" href={`/${locale}/stock?focus=${encodeURIComponent(p.name_ar)}`}>{t(locale, "file")}</a>
        {note ? <span className={`ms-auto text-[11px] font-semibold ${note === "saved" ? "text-accent" : "text-danger"}`}>{note === "saved" ? t(locale, "saved_short") : t(locale, "failed_short")}</span> : null}
      </span>

      {editing ? (
        <div className="cat-edit" role="dialog" aria-label={t(locale, "edit")}>
          <div className="text-[11px] font-semibold text-muted">{nm}</div>
          <label className="block text-[11px] text-muted">{t(locale, "category")}
            <input autoFocus className="input mt-0.5 h-8 w-full text-xs" value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <div className="flex gap-1.5">
            <label className="block flex-1 text-[11px] text-muted">{t(locale, "min_stock")}
              <input className="input mt-0.5 h-8 w-full text-xs tabular-nums" inputMode="numeric" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
            </label>
            {branchId ? (
              <label className="block flex-1 text-[11px] text-muted">{t(locale, "price")}
                <input className="input mt-0.5 h-8 w-full text-xs tabular-nums" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
              </label>
            ) : null}
          </div>
          <label className="block text-[11px] text-muted">{t(locale, "shelf_order")}
            <input className="input mt-0.5 h-8 w-full text-xs tabular-nums" inputMode="numeric" placeholder="—"
                   value={shelfOrder} onChange={(e) => setShelfOrder(e.target.value)} data-testid={`catalogue-order-${p.sku}`} />
          </label>
          <div className="mt-auto flex gap-1.5">
            <button type="button" className="btn btn-sm flex-1" disabled={busy} onClick={save}>{t(locale, "save")}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setCategory(savedCategory); setMinStock(String(savedMin)); setPrice(savedPrice); setShelfOrder(savedShelf); setEditing(false); }}>{t(locale, "cancel")}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
