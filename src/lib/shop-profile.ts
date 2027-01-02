/**
 * The shop's own description of itself: who it is, what money it takes, what a receipt carries and
 * how the product behaves. Everything here is the owner's to fill; nothing is invented. A field he
 * has not filled reads as «غير متاح بعد» and stays editable.
 */
export type ShopIdentityBlock = {
  name_ar: string; name_en: string; slogan: string;
  phone: string; whatsapp: string; address: string;
  tax_no: string; cr_no: string;
};
export type CurrencyBlock = {
  code: string; symbol: string; decimals: number; position: "before" | "after";
};
export type ReceiptBlock = {
  header: string; footer: string; show_logo: boolean; prefix: string; paper: "80mm" | "58mm" | "a4";
};
export type BasicsBlock = {
  locale: "ar" | "en"; timezone: string; date_format: "dmy" | "mdy" | "ymd"; tax_rate: number;
};
export type LogoBlock = { light: string | null; dark: string | null };
export type ShopProfile = {
  identity: ShopIdentityBlock; currency: CurrencyBlock; receipt: ReceiptBlock;
  basics: BasicsBlock; logo: LogoBlock;
};

export const PROFILE_DEFAULT: ShopProfile = {
  identity: { name_ar: "", name_en: "", slogan: "", phone: "", whatsapp: "", address: "", tax_no: "", cr_no: "" },
  currency: { code: "EGP", symbol: "ج.م", decimals: 2, position: "after" },
  receipt: { header: "", footer: "", show_logo: true, prefix: "", paper: "80mm" },
  basics: { locale: "ar", timezone: "Africa/Cairo", date_format: "dmy", tax_rate: 0 },
  logo: { light: null, dark: null },
};

const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A logo arrives as a data URL from the browser, is checked for type and size, and is stored as it
    came: no image library, no re-encoding, and a file that is too large is refused with a sentence. */
export function logoFrom(v: unknown): string | null {
  if (typeof v !== "string" || !v.startsWith("data:image/")) return null;
  if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/.test(v)) return null;
  return v.length <= 400_000 ? v : null;
}

export function profileFrom(raw: unknown): ShopProfile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const id = (r.identity ?? {}) as Record<string, unknown>;
  const cur = (r.currency ?? {}) as Record<string, unknown>;
  const rec = (r.receipt ?? {}) as Record<string, unknown>;
  const bas = (r.basics ?? {}) as Record<string, unknown>;
  const logo = (r.logo ?? {}) as Record<string, unknown>;
  const decimals = Number(cur.decimals);
  const taxRate = Number(bas.tax_rate);
  return {
    identity: {
      name_ar: text(id.name_ar, 80), name_en: text(id.name_en, 80), slogan: text(id.slogan, 120),
      phone: text(id.phone, 30), whatsapp: text(id.whatsapp, 30), address: text(id.address, 240),
      tax_no: text(id.tax_no, 40), cr_no: text(id.cr_no, 40),
    },
    currency: {
      code: text(cur.code, 8).toUpperCase() || "EGP",
      symbol: text(cur.symbol, 8) || "ج.م",
      decimals: Number.isFinite(decimals) ? Math.min(4, Math.max(0, Math.trunc(decimals))) : 2,
      position: cur.position === "before" ? "before" : "after",
    },
    receipt: {
      header: text(rec.header, 200), footer: text(rec.footer, 300),
      show_logo: rec.show_logo !== false, prefix: text(rec.prefix, 12).toUpperCase(),
      paper: rec.paper === "58mm" || rec.paper === "a4" ? rec.paper : "80mm",
    },
    basics: {
      locale: bas.locale === "en" ? "en" : "ar",
      timezone: text(bas.timezone, 60) || "Africa/Cairo",
      date_format: bas.date_format === "mdy" || bas.date_format === "ymd" ? bas.date_format : "dmy",
      tax_rate: Number.isFinite(taxRate) ? Math.min(100, Math.max(0, taxRate)) : 0,
    },
    logo: { light: logoFrom(logo.light), dark: logoFrom(logo.dark) },
  };
}
