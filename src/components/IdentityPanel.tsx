"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t, type Locale } from "@/lib/i18n";
import { ACCENT_PRESETS, isHex } from "@/lib/theme";
import type { ShopIdentity } from "@/lib/shop-settings";

/** The shop's own identity and colour. Every control here writes a stored value that something
    else already reads: the name is what the header and the till band print, the number is what the
    WhatsApp tile dials, the colour is the stylesheet's accent token. Anything without a stored
    value behind it says «غير متاح بعد» instead of pretending to work. */
export function IdentityPanel({ locale, initialShop, initialAccent }: {
  locale: Locale; initialShop: ShopIdentity; initialAccent: string;
}) {
  const ar = locale === "ar";
  const router = useRouter();
  const [shop, setShop] = useState(initialShop);
  const [accent, setAccent] = useState(initialAccent);
  const [hex, setHex] = useState(initialAccent);
  const [busy, setBusy] = useState<"identity" | "theme" | null>(null);
  const [note, setNote] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);

  async function save(action: "identity" | "theme", body: Record<string, unknown>) {
    setBusy(action); setNote(null);
    try {
      const res = await fetch("/api/settings/shop", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
      if (!res.ok) throw new Error();
      setNote({ kind: "ok", text: ar ? "تم الحفظ — التغيير ظاهر الآن" : "Saved - the change is live" });
      router.refresh();
    } catch {
      setNote({ kind: "bad", text: ar ? "تعذّر الحفظ" : "Could not save" });
    } finally { setBusy(null); }
  }

  const soon = ar ? "غير متاح بعد" : "Not available yet";
  return (
    <div className="space-y-3">
      <section className="card card-pad" data-testid="settings-identity">
        <h2 className="h2 mb-1">{ar ? "الهوية" : "Identity"}</h2>
        <p className="mb-3 text-xs text-muted">{ar ? "الاسم الذي يظهر في الشريط وعلى شريط الكاشير." : "The name the header and the till band print."}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="shop-name-ar">{ar ? "الاسم بالعربية" : "Name in Arabic"}</label>
            <input id="shop-name-ar" className="input" value={shop.name_ar} onChange={(e) => setShop({ ...shop, name_ar: e.target.value })} data-testid="settings-name-ar" />
          </div>
          <div>
            <label className="label" htmlFor="shop-name-en">{ar ? "الاسم بالإنجليزية" : "Name in English"}</label>
            <input id="shop-name-en" className="input" dir="ltr" value={shop.name_en} onChange={(e) => setShop({ ...shop, name_en: e.target.value })} data-testid="settings-name-en" />
          </div>
          <div>
            <label className="label" htmlFor="shop-whatsapp">{ar ? "رقم واتساب الصيدلية" : "Pharmacy WhatsApp number"}</label>
            <input id="shop-whatsapp" className="input" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={shop.whatsapp}
                   onChange={(e) => setShop({ ...shop, whatsapp: e.target.value })} data-testid="settings-whatsapp" />
            <p className="mt-1 text-[11px] text-muted">{ar ? "الزر في الشريط السفلي يفتح محادثة على هذا الرقم." : "The bar tile opens a chat on this number."}</p>
          </div>
          <div>
            <span className="label">{ar ? "العملة" : "Currency"}</span>
            <p className="input flex items-center justify-between text-muted" aria-disabled>
              <span>{shop.currency}</span><span className="text-[11px]">{soon}</span>
            </p>
            <p className="mt-1 text-[11px] text-muted">{ar ? "الأسعار تُطبع بالجنيه المصري في كل مكان، وتغييرها يحتاج مرور العملة على كل مبلغ." : "Every amount is printed in EGP today; changing it needs the currency to reach every figure."}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" className="btn-primary h-11 px-4" disabled={busy !== null}
                  onClick={() => save("identity", { shop })} data-testid="settings-save-identity">
            {busy === "identity" ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "حفظ الهوية" : "Save identity")}
          </button>
          <span className="text-[11px] text-muted">{ar ? "الشعار" : "Logo"}: {soon}</span>
        </div>
      </section>

      <section className="card card-pad" data-testid="settings-theme">
        <h2 className="h2 mb-1">{ar ? "المظهر" : "Appearance"}</h2>
        <p className="mb-3 text-xs text-muted">{ar ? "اللون الأساسي يُعاد به تلوين النظام كله: الأزرار والروابط والشرائح وشريط الكاشير." : "The primary colour retints the whole system: buttons, links, chips and the till band."}</p>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_PRESETS.map((p) => (
            <button key={p.hex} type="button" onClick={() => { setAccent(p.hex); setHex(p.hex); }}
                    aria-pressed={accent === p.hex} title={ar ? p.name_ar : p.name_en}
                    data-testid={`settings-accent-${p.hex.slice(1)}`}
                    className={`h-11 w-11 rounded-full ring-2 transition-transform active:scale-95 ${accent === p.hex ? "ring-ink" : "ring-transparent"}`}
                    style={{ backgroundColor: p.hex }} />
          ))}
          <input className="input h-11 w-28" dir="ltr" value={hex} onChange={(e) => { setHex(e.target.value); if (isHex(e.target.value)) setAccent(e.target.value); }}
                 aria-label={ar ? "لون مخصص" : "Custom colour"} data-testid="settings-accent-hex" />
          <button type="button" className="btn-primary h-11 px-4" disabled={busy !== null || !isHex(accent)}
                  onClick={() => save("theme", { theme: { accent } })} data-testid="settings-save-theme">
            {busy === "theme" ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "تطبيق اللون" : "Apply colour")}
          </button>
        </div>
        <dl className="mt-3 grid gap-2 text-[11.5px] text-muted sm:grid-cols-3">
          <div>{ar ? "الخط" : "Font"}: {soon}</div>
          <div>{ar ? "استدارة الحواف" : "Corner radius"}: {soon}</div>
          <div>{ar ? "كثافة العرض" : "Density"}: {soon}</div>
        </dl>
      </section>

      {note ? <p role="status" data-testid="settings-identity-note" className={`text-sm ${note.kind === "ok" ? "text-success" : "text-danger"}`}>{note.text}</p> : null}
    </div>
  );
}
