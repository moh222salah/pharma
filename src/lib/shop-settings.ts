/** The shop's own settings, in one place: what a receipt carries, and where a cashier lands
    when he signs in. Both are the owner's decisions, so they are switches with a stated default
    rather than an assumption baked into the code, and every surface reads the same value:
    the receipt card at the till, the 80mm print, the browser receipt and the receipt page. */

export type ReceiptSettings = {
  header_ar: string; header_en: string; footer_ar: string; footer_en: string;
  show_address: boolean; show_phone: boolean;
};
export type CashierLanding = "today" | "pos";
export type ShopSettings = { receipt: ReceiptSettings; cashierLanding: CashierLanding };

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
