const LRI = "\u2066"; // left-to-right isolate, so amounts stay readable inside RTL text
const PDI = "\u2069";

/**
 * The shop's money, in one place. The code, the symbol, how many decimals and whether the symbol
 * leads or trails are the owner's own settings; every figure in the product - the till, the
 * invoices, the reports, the exports and the receipt - is printed through this file, so changing
 * the currency changes all of them at once instead of drifting apart.
 */
export type Currency = { code: string; symbol: string; decimals: number; position: "before" | "after" };

export const CURRENCY_DEFAULT: Currency = { code: "EGP", symbol: "ج.م", decimals: 2, position: "after" };

/** The server's copy, set once per request from the stored settings before anything renders. */
let stored: Currency = CURRENCY_DEFAULT;

export function cleanCurrency(raw: unknown): Currency {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const decimals = Number(r.decimals);
  return {
    code: text(r.code, 8).toUpperCase() || CURRENCY_DEFAULT.code,
    symbol: text(r.symbol, 8) || CURRENCY_DEFAULT.symbol,
    decimals: Number.isFinite(decimals) ? Math.min(4, Math.max(0, Math.trunc(decimals))) : CURRENCY_DEFAULT.decimals,
    position: r.position === "before" ? "before" : "after",
  };
}

export function setCurrency(raw: unknown): void {
  stored = cleanCurrency(raw);
}

/** The browser gets the same value before paint (the layout writes it), so a figure rendered on
    the server and the same figure rendered after hydration read identically. */
export function activeCurrency(): Currency {
  if (typeof window !== "undefined") {
    const w = (window as unknown as { __pharmaCurrency?: Currency }).__pharmaCurrency;
    if (w && typeof w === "object" && typeof w.code === "string") return w;
  }
  return stored;
}

/**
 * Money is always shown with Western digits and a left-to-right isolate:
 * in an Arabic RTL line the bidi algorithm otherwise reverses "25.00" to "00.25".
 */
export function egp(value: number | string, locale = "ar"): string {
  const c = activeCurrency();
  const n = typeof value === "string" ? Number(value) : value;
  const safe = Number.isFinite(n) ? n : 0;
  const formatted = new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG", {
    minimumFractionDigits: c.decimals,
    maximumFractionDigits: c.decimals,
  }).format(safe);
  // The currency is written by hand, without the abbreviation's trailing dot: inside a
  // left-to-right isolate that dot lands at the start of the figure and reads as a stray mark.
  // A non-breaking space holds the figure and its currency on one line: a receipt that breaks
  // "43.75 ج." onto one line and "م" onto the next reads as a mistake at the counter.
  const label = locale === "ar" ? c.symbol : c.code;
  const body = c.position === "before" ? `${label}\u00A0${formatted}` : `${formatted}\u00A0${label}`;
  return `${LRI}${body}${PDI}`;
}

/** Plain number with Western digits, no currency. */
export function num(value: number | string, locale = "ar"): string {
  const n = typeof value === "string" ? Number(value) : value;
  const safe = Number.isFinite(n) ? n : 0;
  const formatted = new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG").format(safe);
  return `${LRI}${formatted}${PDI}`;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
