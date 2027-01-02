"use client";

import { useRef, useState } from "react";
import type { Locale } from "@/lib/types";
import { PROFILE_DEFAULT, type ShopProfile } from "@/lib/shop-profile";

/**
 * The shop's own description of itself. Every field here is his: nothing is prefilled with a value
 * we invented, and a field he has not filled reads «غير متاح بعد» and stays editable. The logo is a
 * picture he uploads twice, once for the light theme and once for the dark one, with a preview, a
 * replace and a remove.
 */
export function ShopProfilePanel({ locale, initial }: { locale: Locale; initial: ShopProfile }) {
  const ar = locale === "ar";
  const [p, setP] = useState<ShopProfile>(initial ?? PROFILE_DEFAULT);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const lightRef = useRef<HTMLInputElement>(null);
  const darkRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof ShopProfile>(block: K, patch: Partial<ShopProfile[K]>) =>
    setP((cur) => ({ ...cur, [block]: { ...(cur[block] as object), ...patch } as ShopProfile[K] }));

  async function pick(file: File | undefined, variant: "light" | "dark") {
    setErr(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|svg\+xml)$/.test(file.type)) {
      setErr(ar ? "الملف لازم يكون صورة PNG أو JPG أو WEBP أو SVG." : "The file must be a PNG, JPG, WEBP or SVG image.");
      return;
    }
    if (file.size > 300_000) {
      setErr(ar ? "حجم الصورة أكبر من ٣٠٠ كيلوبايت. صغّرها وحاول تاني." : "The image is larger than 300KB. Make it smaller and try again.");
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result ?? ""));
      r.onerror = () => reject(new Error("read"));
      r.readAsDataURL(file);
    }).catch(() => "");
    if (!data) { setErr(ar ? "مقدرتش أقرأ الصورة." : "The image could not be read."); return; }
    set("logo", { [variant]: data } as Partial<ShopProfile["logo"]>);
  }

  async function save() {
    setBusy(true); setErr(null); setSaved(null);
    try {
      const res = await fetch("/api/settings/shop", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "profile", profile: p }),
      });
      if (!res.ok) throw new Error("save");
      setSaved(ar ? "تم الحفظ." : "Saved.");
    } catch {
      setErr(ar ? "مقدرتش أحفظ. حاول تاني." : "Could not save. Try again.");
    } finally { setBusy(false); }
  }

  const field = (label: string, value: string, onChange: (v: string) => void, opts?: { dir?: "ltr"; type?: string; placeholder?: string }) => (
    <label className="block">
      <span className="mb-1 block text-[12px] font-semibold text-muted">{label}</span>
      <input className="input w-full" dir={opts?.dir} type={opts?.type ?? "text"} value={value}
             placeholder={opts?.placeholder ?? (ar ? "غير متاح بعد" : "Not set yet")}
             onChange={(e) => onChange(e.target.value)} />
    </label>
  );

  return (
    <section className="card mb-4 p-4" data-testid="shop-profile">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="h2">{ar ? "هوية الصيدلية والعملة" : "Shop identity and currency"}</h2>
        <button type="button" className="btn-primary btn-sm" onClick={save} disabled={busy} data-testid="profile-save">
          {busy ? (ar ? "جارٍ الحفظ…" : "Saving…") : (ar ? "حفظ" : "Save")}
        </button>
      </div>

      {/* Logo: one picture for each theme, each with its own preview. */}
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        {(["light", "dark"] as const).map((variant) => (
          <div key={variant} className="rounded-xl border border-line p-3">
            <div className="mb-2 text-[12px] font-semibold text-muted">
              {variant === "light" ? (ar ? "الشعار (الوضع النهاري)" : "Logo (light)") : (ar ? "الشعار (الوضع الليلي)" : "Logo (dark)")}
            </div>
            <div className="mb-2 grid h-16 place-items-center rounded-lg bg-surface-2">
              {p.logo[variant]
                ? <img src={p.logo[variant] as string} alt="" className="max-h-14 max-w-full object-contain" />
                : <span className="text-[12px] text-muted">{ar ? "غير متاح بعد" : "Not set yet"}</span>}
            </div>
            <input ref={variant === "light" ? lightRef : darkRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden"
                   onChange={(e) => pick(e.target.files?.[0], variant)} data-testid={`logo-${variant}`} />
            <div className="flex gap-2">
              <button type="button" className="btn-ghost btn-sm" onClick={() => (variant === "light" ? lightRef : darkRef).current?.click()}>
                {p.logo[variant] ? (ar ? "استبدال" : "Replace") : (ar ? "رفع صورة" : "Upload")}
              </button>
              {p.logo[variant] ? (
                <button type="button" className="btn-ghost btn-sm" onClick={() => set("logo", { [variant]: null } as Partial<ShopProfile["logo"]>)}>
                  {ar ? "إزالة" : "Remove"}
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {field(ar ? "الاسم بالعربية" : "Name in Arabic", p.identity.name_ar, (v) => set("identity", { name_ar: v }))}
        {field(ar ? "الاسم بالإنجليزية" : "Name in English", p.identity.name_en, (v) => set("identity", { name_en: v }), { dir: "ltr" })}
        {field(ar ? "الشعار النصي" : "Slogan", p.identity.slogan, (v) => set("identity", { slogan: v }))}
        {field(ar ? "الهاتف" : "Phone", p.identity.phone, (v) => set("identity", { phone: v }), { dir: "ltr" })}
        {field(ar ? "واتساب" : "WhatsApp", p.identity.whatsapp, (v) => set("identity", { whatsapp: v }), { dir: "ltr" })}
        {field(ar ? "العنوان" : "Address", p.identity.address, (v) => set("identity", { address: v }))}
        {field(ar ? "الرقم الضريبي" : "Tax registration", p.identity.tax_no, (v) => set("identity", { tax_no: v }), { dir: "ltr" })}
        {field(ar ? "السجل التجاري" : "Commercial register", p.identity.cr_no, (v) => set("identity", { cr_no: v }), { dir: "ltr" })}
      </div>

      <h3 className="mb-2 mt-5 text-[13px] font-bold">{ar ? "العملة" : "Currency"}</h3>
      <div className="grid gap-3 sm:grid-cols-4">
        {field(ar ? "الكود" : "Code", p.currency.code, (v) => set("currency", { code: v }), { dir: "ltr" })}
        {field(ar ? "الرمز" : "Symbol", p.currency.symbol, (v) => set("currency", { symbol: v }))}
        {field(ar ? "عدد الخانات العشرية" : "Decimals", String(p.currency.decimals), (v) => set("currency", { decimals: Number(v) || 0 }), { dir: "ltr", type: "number" })}
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "موضع الرمز" : "Symbol position"}</span>
          <select className="input w-full" value={p.currency.position} onChange={(e) => set("currency", { position: e.target.value as "before" | "after" })}>
            <option value="after">{ar ? "بعد الرقم" : "After the amount"}</option>
            <option value="before">{ar ? "قبل الرقم" : "Before the amount"}</option>
          </select>
        </label>
      </div>

      <h3 className="mb-2 mt-5 text-[13px] font-bold">{ar ? "الإيصال والفاتورة" : "Receipt and invoice"}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {field(ar ? "نص أعلى الإيصال" : "Receipt header", p.receipt.header, (v) => set("receipt", { header: v }))}
        {field(ar ? "نص أسفل الإيصال" : "Receipt footer", p.receipt.footer, (v) => set("receipt", { footer: v }))}
        {field(ar ? "بادئة رقم الفاتورة" : "Invoice prefix", p.receipt.prefix, (v) => set("receipt", { prefix: v }), { dir: "ltr" })}
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "حجم الورق" : "Paper"}</span>
          <select className="input w-full" value={p.receipt.paper} onChange={(e) => set("receipt", { paper: e.target.value as ShopProfile["receipt"]["paper"] })}>
            <option value="80mm">80mm</option>
            <option value="58mm">58mm</option>
            <option value="a4">A4</option>
          </select>
        </label>
      </div>
      <label className="mt-3 flex items-center gap-2 text-[12.5px] font-semibold">
        <input type="checkbox" checked={p.receipt.show_logo} onChange={(e) => set("receipt", { show_logo: e.target.checked })} />
        {ar ? "طباعة الشعار على الإيصال" : "Print the logo on the receipt"}
      </label>

      <h3 className="mb-2 mt-5 text-[13px] font-bold">{ar ? "الأساسيات" : "Basics"}</h3>
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "اللغة الافتراضية" : "Default language"}</span>
          <select className="input w-full" value={p.basics.locale} onChange={(e) => set("basics", { locale: e.target.value as "ar" | "en" })}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </label>
        {field(ar ? "المنطقة الزمنية" : "Timezone", p.basics.timezone, (v) => set("basics", { timezone: v }), { dir: "ltr" })}
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "تنسيق التاريخ" : "Date format"}</span>
          <select className="input w-full" value={p.basics.date_format} onChange={(e) => set("basics", { date_format: e.target.value as ShopProfile["basics"]["date_format"] })}>
            <option value="dmy">31/12/2027</option>
            <option value="mdy">12/31/2027</option>
            <option value="ymd">2027-12-31</option>
          </select>
        </label>
        {field(ar ? "نسبة الضريبة الافتراضية %" : "Default tax rate %", String(p.basics.tax_rate), (v) => set("basics", { tax_rate: Number(v) || 0 }), { dir: "ltr", type: "number" })}
      </div>

      {err ? <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-[12.5px] font-semibold text-danger" role="alert">{err}</p> : null}
      {saved ? <p className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-[12.5px] font-semibold text-accent" role="status">{saved}</p> : null}
    </section>
  );
}
