const LRI = "\u2066"; // left-to-right isolate, so amounts stay readable inside RTL text
const PDI = "\u2069";

/**
 * Money is always shown with Western digits and a left-to-right isolate:
 * in an Arabic RTL line the bidi algorithm otherwise reverses "25.00" to "00.25".
 */
export function egp(value: number | string, locale = "ar"): string {
  const n = typeof value === "string" ? Number(value) : value;
  const safe = Number.isFinite(n) ? n : 0;
  const formatted = new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  // The currency is written by hand, without the abbreviation's trailing dot: inside a
  // left-to-right isolate that dot lands at the start of the figure and reads as a stray mark.
  return `${LRI}${formatted} ${locale === "ar" ? "ج.م" : "EGP"}${PDI}`;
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
