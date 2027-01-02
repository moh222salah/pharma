"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/types";
import { PROFILE_DEFAULT, type ShopProfile } from "@/lib/shop-profile";
import { isRealTimeZone } from "@/lib/dates";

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
  /** A sample of what the chosen zone and order actually print. It is drawn after the first paint:
      the server has no idea what the reader's clock says, and a date that changes on hydration is
      exactly what this section exists to prevent. */
  const [sample, setSample] = useState<{ date: string; time: string } | null>(null);
  const lightRef = useRef<HTMLInputElement>(null);
  const darkRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: p.basics.timezone, day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false,
    });
    try {
      const parts: Record<string, string> = {};
      for (const part of fmt.formatToParts(new Date())) if (part.type !== "literal") parts[part.type] = part.value;
      const date = p.basics.date_format === "mdy"
        ? `${parts.month}/${parts.day}/${parts.year}`
        : p.basics.date_format === "ymd"
          ? `${parts.year}/${parts.month}/${parts.day}`
          : `${parts.day}/${parts.month}/${parts.year}`;
      setSample({ date, time: `${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}` });
    } catch {
      setSample(null);
    }
  }, [p.basics.timezone, p.basics.date_format]);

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
    setErr(null); setSaved(null);
    if (!isRealTimeZone(p.basics.timezone)) {
      setErr(ar
        ? "اسم المنطقة الزمنية غير معروف. اكتبه بالشكل العالمي، مثل Africa/Cairo."
        : "That timezone name is not recognised. Write it the standard way, such as Africa/Cairo.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/settings/shop", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "profile", profile: p }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        if (body?.error === "bad_timezone") {
          setErr(ar
            ? "السيرفر مش عارف المنطقة الزمنية دي. اكتبها بالشكل العالمي، مثل Africa/Cairo."
            : "The server does not know that timezone. Write it the standard way, such as Africa/Cairo.");
          setBusy(false);
          return;
        }
        throw new Error("save");
      }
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

      {/* The logo: one compact row per theme instead of two tall boxes. The thumbnail is the
          preview, the row says whether a picture is set, and the two actions sit beside it. */}
      <div className="mb-4 overflow-hidden rounded-xl border border-line" data-testid="logo-rows">
        {(["light", "dark"] as const).map((variant, i) => (
          <div key={variant}
               className={`flex items-center gap-3 px-3 py-2 transition-colors hover:bg-surface-2/60 ${i ? "border-t border-line" : ""}`}>
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-surface-2">
              {p.logo[variant] ? (
                <img src={p.logo[variant] as string} alt="" className="max-h-8 max-w-8 object-contain" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                  <rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M4 17l5-4 4 3 3-2 4 3" />
                </svg>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-ink">
                {variant === "light" ? (ar ? "شعار الوضع النهاري" : "Logo, light") : (ar ? "شعار الوضع الليلي" : "Logo, dark")}
              </div>
              <div className="truncate text-[11px] text-muted">
                {p.logo[variant] ? (ar ? "مرفوع وجاهز" : "Uploaded") : (ar ? "غير متاح بعد" : "Not set yet")}
              </div>
            </div>
            <input ref={variant === "light" ? lightRef : darkRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden"
                   onChange={(e) => pick(e.target.files?.[0], variant)} data-testid={`logo-${variant}`} />
            <button type="button" className="btn-ghost btn-sm shrink-0"
                    onClick={() => (variant === "light" ? lightRef : darkRef).current?.click()}>
              {p.logo[variant] ? (ar ? "استبدال" : "Replace") : (ar ? "رفع صورة" : "Upload")}
            </button>
            {p.logo[variant] ? (
              <button type="button" aria-label={ar ? "إزالة الشعار" : "Remove the logo"}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      onClick={() => set("logo", { [variant]: null } as Partial<ShopProfile["logo"]>)}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            ) : null}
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

      <h3 className="mb-2 mt-5 text-[13px] font-bold">{ar ? "الأساسيات" : "Basics"}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "اللغة الافتراضية" : "Default language"}</span>
          <select className="input w-full" value={p.basics.locale}
                  onChange={(e) => set("basics", { locale: e.target.value as "ar" | "en" })} data-testid="basics-locale">
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
          <span className="mt-1 block text-[11.5px] text-muted">
            {ar ? "اللغة اللي يفتح بها أي رابط من غير لغة فيه." : "The language a link with no language in it opens in."}
          </span>
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "المنطقة الزمنية" : "Timezone"}</span>
          <input className="input w-full" dir="ltr" list="pharma-timezones" value={p.basics.timezone}
                 onChange={(e) => set("basics", { timezone: e.target.value })} data-testid="basics-timezone" />
          <datalist id="pharma-timezones">
            {["Africa/Cairo", "Africa/Alexandria", "Africa/Casablanca", "Asia/Riyadh", "Asia/Dubai", "Asia/Amman",
              "Asia/Beirut", "Asia/Baghdad", "Asia/Kuwait", "Asia/Qatar", "Europe/London", "Europe/Paris", "UTC"]
              .map((z) => <option key={z} value={z} />)}
          </datalist>
          <span className="mt-1 block text-[11.5px] text-muted" dir="ltr">
            {sample ? `${sample.date} · ${sample.time}` : "—"}
          </span>
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "شكل التاريخ" : "Date format"}</span>
          <select className="input w-full" value={p.basics.date_format}
                  onChange={(e) => set("basics", { date_format: e.target.value as "dmy" | "mdy" | "ymd" })} data-testid="basics-date-format">
            <option value="dmy">{ar ? "يوم / شهر / سنة" : "Day / month / year"}</option>
            <option value="mdy">{ar ? "شهر / يوم / سنة" : "Month / day / year"}</option>
            <option value="ymd">{ar ? "سنة / شهر / يوم" : "Year / month / day"}</option>
          </select>
          <span className="mt-1 block text-[11.5px] text-muted" dir="ltr">
            {p.basics.date_format === "mdy" ? "12/31/2026" : p.basics.date_format === "ymd" ? "2026/12/31" : "31/12/2026"}
          </span>
        </label>

        <label className="block">
          <span className="mb-1 block text-[12px] font-semibold text-muted">{ar ? "نسبة الضريبة الافتراضية" : "Default tax rate"}</span>
          <div className="flex items-center gap-2">
            <input className="input w-full" dir="ltr" type="number" min={0} max={100} step="0.1"
                   value={String(p.basics.tax_rate)}
                   onChange={(e) => set("basics", { tax_rate: Number(e.target.value) || 0 })} data-testid="basics-tax-rate" />
            <span className="text-[12.5px] font-semibold text-muted">%</span>
          </div>
          <span className="mt-1 block text-[11.5px] text-muted">
            {ar ? "بتتحط جاهزة في أي منتج جديد، وتقدر تغيّرها للمنتج نفسه." : "Filled in for every new product, and can still be changed on the product itself."}
          </span>
        </label>
      </div>

      {err ? <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-[12.5px] font-semibold text-danger" role="alert">{err}</p> : null}
      {saved ? <p className="mt-3 rounded-lg bg-accent/10 px-3 py-2 text-[12.5px] font-semibold text-accent" role="status">{saved}</p> : null}
    </section>
  );
}
