/** The shop's own settings, in one place: what a receipt carries, and where a cashier lands
    when he signs in. Both are the owner's decisions, so they are switches with a stated default
    rather than an assumption baked into the code, and every surface reads the same value:
    the receipt card at the till, the 80mm print, the browser receipt and the receipt page. */

export type ReceiptSettings = {
  header_ar: string; header_en: string; footer_ar: string; footer_en: string;
  show_address: boolean; show_phone: boolean;
};
export type CashierLanding = "today" | "pos";
export type ShopSettings = { receipt: ReceiptSettings; cashierLanding: CashierLanding; shop: ShopIdentity; theme: import("./theme").Theme; profile: import("./shop-profile").ShopProfile };

export const RECEIPT_DEFAULT: ReceiptSettings = {
  header_ar: "", header_en: "", footer_ar: "", footer_en: "",
  show_address: false, show_phone: false,
};

export function receiptSettings(raw: unknown): ReceiptSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    header_ar: text(r.header_ar), header_en: text(r.header_en),
    footer_ar: text(r.footer_ar), footer_en: text(r.footer_en),
    show_address: r.show_address === true,
    show_phone: r.show_phone === true,
  };
}

/** A number a customer can dial. Three branches hold placeholder values and two hold none, so
    the line only appears for something that could actually be rung: four digits printed under a
    pharmacy's name is worse than no line at all, and it is the customer who would notice. */
export function printablePhone(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  return raw.replace(/\D/g, "").length >= 8 ? raw : null;
}

export function receiptContact(
  settings: { show_address?: boolean; show_phone?: boolean },
  branch: { address?: string | null; phone?: string | null },
): { address: string | null; phone: string | null } {
  return {
    address: settings.show_address ? ((branch.address ?? "").trim() || null) : null,
    phone: settings.show_phone ? printablePhone(branch.phone) : null,
  };
}

export function landingFrom(raw: unknown): CashierLanding {
  // The shop's order: a cashier or a pharmacist lands on the till. Until the owner says otherwise
  // that is the default, and the switch on the settings screen is how it is changed.
  if (raw === "today") return "today";
  if (raw && typeof raw === "object" && (raw as Record<string, unknown>).mode === "today") return "today";
  return "pos";
}

/** Where a person lands after signing in. The switch is the owner's answer to "should a cashier
    start at the till or at his own day", and it applies to the counter roles only: the owner and
    a manager always open on the home screen, because their first question is never a sale. */
export function landingPathFor(user: { role: string }, landing: CashierLanding): "today" | "pos" {
  if (landing !== "pos") return "today";
  if (user.role === "owner" || user.role === "manager") return "today";
  return "pos";
}

/** The pharmacy itself: the name that belongs on the header and the number a customer writes to.
    Both are the owner's, so neither is assumed here - an empty value stays empty and the screens
    say what is missing instead of showing a placeholder that reads like a real name. */
export type ShopIdentity = { name_ar: string; name_en: string; whatsapp: string; currency: string };

export const SHOP_DEFAULT: ShopIdentity = { name_ar: "", name_en: "", whatsapp: "", currency: "EGP" };

export function shopIdentity(raw: unknown): ShopIdentity {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const currency = text(r.currency).toUpperCase();
  return { name_ar: text(r.name_ar), name_en: text(r.name_en), whatsapp: text(r.whatsapp), currency: /^[A-Z]{3}$/.test(currency) ? currency : "EGP" };
}

/** The name a screen shows: the pharmacy's own when it is stored, the branch otherwise, and the
    caller decides what to do when both are empty. */
export function shopName(shop: ShopIdentity, locale: "ar" | "en", fallback: string): string {
  const own = locale === "ar" ? (shop.name_ar || shop.name_en) : (shop.name_en || shop.name_ar);
  return own || fallback;
}

/** An Egyptian number is written locally with a leading zero and dialled with 20 in front of it.
    Anything else is passed as the digits it is, so a stored international number is never mangled. */
export function whatsappHref(number: string, message: string): string | null {
  const digits = (number || "").replace(/\D/g, "");
  if (digits.length < 8) return null;
  const intl = digits.startsWith("0") ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}
