import { t, type Dict, type Locale } from "./i18n";

/**
 * A value that came out of the database is not a word anyone should read. Every enum
 * that reaches a screen goes through here, and anything new gets a readable fallback
 * instead of leaking its storage name.
 */
function humanize(raw: string): string {
  return raw
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

function fromDict(locale: Locale, key: string): string | null {
  const value = (t as any)(locale, key);
  return typeof value === "string" && value !== key ? value : null;
}

export function methodLabel(locale: Locale, method: string): string {
  return fromDict(locale, `pay_${method}`) ?? humanize(method);
}

export function movementLabel(locale: Locale, kind: string): string {
  return fromDict(locale, `move_${kind}`) ?? humanize(kind);
}

export function statusLabel(locale: Locale, status: string): string {
  return fromDict(locale, `status_${status}`) ?? humanize(status);
}

export function printKindLabel(locale: Locale, kind: string): string {
  return fromDict(locale, `print_kind_${kind}`) ?? humanize(kind);
}

export function actionLabel(locale: Locale, action: string): string {
  return fromDict(locale, `action_${action.replace(/\./g, "_")}`) ?? humanize(action);
}

/**
 * Free text is left alone, but a stored token that slipped into a sentence is read out
 * in words: "receipt" is a value, "إيصال" is what a person reads.
 */
export function anyLabel(locale: Locale, text: string): string {
  const raw = (text ?? "").trim();
  if (!raw) return "";
  if (!/^[a-z][a-z0-9_.-]*$/i.test(raw)) return raw;
  return (
    fromDict(locale, `print_kind_${raw}`) ??
    fromDict(locale, `move_${raw}`) ??
    fromDict(locale, `status_${raw}`) ??
    fromDict(locale, `pay_${raw}`) ??
    fromDict(locale, `role_${raw}`) ??
    humanize(raw)
  );
}

export function roleLabel(locale: Locale, role: string): string {
  return fromDict(locale, `role_${role}`) ?? humanize(role);
}
