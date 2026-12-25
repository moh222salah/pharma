"use client";

/* One card, two modes. The till's card sells; this one manages. Same frame, same drawing, same
   name and price position, so the two screens read as one product: what changes is the action at
   the foot of the card and the two facts a catalogue needs (cost and ready state). */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormArt } from "./FormArt";
import { splitName } from "@/lib/names";
import { t, type Locale } from "@/lib/i18n";
import { egp, num } from "@/lib/money";

export type CatalogueRow = {
  id: string; sku: string; name_ar: string; name_en: string; category: string | null;
  price: string | null; stock_total: number; min_stock: number; active: boolean; cost: string | null;
};

export function CatalogueCard({ p, locale, canWrite, priceText, branchId }: { p: CatalogueRow; locale: Locale; canWrite: boolean; priceText: string; branchId: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState(p.category ?? "");
  const [minStock, setMinStock] = useState(String(p.min_stock));
  const [price, setPrice] = useState(p.price ?? "");

  const nm = splitName(locale === "ar" ? p.name_ar : p.name_en).primary.replace(/[\s.]+$/, "");
  const latin = /[A-Za-z]/.test(nm) && !/[\u0600-\u06FF]/.test(nm);
  const low = Number(p.stock_total) <= Number(p.min_stock);
  const out = Number(p.stock_total) <= 0;

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/products", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: p.id, ...body }) });
      if (!res.ok) throw new Error();
      setEditing(false);
      router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <div className="pos-card" data-row data-testid={`catalogue-card-${p.sku}`}>
      {canWrite ? (
        <button
          type="button"
          onClick={() => patch({ active: !p.active })}
          disabled={busy}
          aria-pressed={p.active}
          aria-label={p.active ? t(locale, "ready_off") : t(locale, "ready_on")}
          title={p.active ? t(locale, "ready_off") : t(locale, "ready_on")}
          data-testid={`catalogue-ready-${p.sku}`}
          className={`pos-ready ${p.active ? "is-on" : ""}`}
        >
          <span aria-hidden>{p.active ? "✓" : "○"}</span>
        </button>
      ) : null}
      <span className="pos-art" data-form-cover>
        <FormArt names={[p.name_ar, p.name_en, p.category ?? ""]} />
        <span className="pos-code">{p.sku}</span>
      </span>
      <span className="mt-1.5 block min-h-[34px] w-full min-w-0 px-1">
        <span dir={latin ? "ltr" : undefined} className="line-clamp-2 min-w-0 text-[13.5px] font-bold leading-[1.35] text-ink">{nm}</span>
      </span>
      <span className="pos-type" title={p.category ?? ""}>{p.category ?? ""}</span>
      <span className="mt-1 flex w-full min-w-0 items-center gap-1 px-1">
        <span className={`pos-chip-stock ${out ? "is-out" : low ? "is-near" : "is-quiet"}`} data-testid={`catalogue-stock-${p.sku}`}>
          {out ? t(locale, "out_of_stock") : `${num(p.stock_total, locale)}`}
        </span>
        {p.cost && Number(p.cost) > 0 ? <span className="text-[11px] text-muted">{t(locale, "cost")}: {egp(p.cost, locale)}</span> : null}
      </span>
      <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-1 px-1 pt-2">
        <span className="pos-price">{priceText}</span>
        <span className={`text-[11px] font-semibold ${p.active ? "text-accent" : "text-muted"}`}>{p.active ? t(locale, "active") : t(locale, "inactive")}</span>
      </span>
      {/* Two actions on one line. The ready state is a corner switch, the way the till keeps its
          star in the corner, so the foot of every card is the same height. */}
      <span className="mt-1.5 flex w-full items-center gap-1 px-1">
        <button type="button" className="btn-ghost btn-sm" disabled={!canWrite} onClick={() => setEditing((v) => !v)} data-testid={`catalogue-edit-${p.sku}`}>
          {t(locale, "edit")}
        </button>
        <a className="btn-ghost btn-sm" href={`/${locale}/stock?focus=${encodeURIComponent(p.name_ar)}`}>{t(locale, "file")}</a>
      </span>
      {editing ? (
        <form
          className="mt-1 w-full space-y-1.5 rounded-xl border border-line bg-surface-2 p-2"
          onSubmit={(e) => { e.preventDefault(); patch({ category, min_stock: Number(minStock), ...(price && branchId ? { prices: { [branchId]: Number(price) } } : {}) }); }}
        >
          <label className="block text-[11px] text-muted">{t(locale, "category")}
            <input className="input mt-0.5 h-9 w-full text-xs" value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label className="block text-[11px] text-muted">{t(locale, "min_stock")}
            <input className="input mt-0.5 h-9 w-full text-xs tabular-nums" inputMode="numeric" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
          </label>
          <div className="flex gap-1.5">
            <button type="submit" className="btn btn-sm flex-1" disabled={busy}>{t(locale, "save")}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(false)}>{t(locale, "cancel")}</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
