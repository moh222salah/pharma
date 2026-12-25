/** Strict format for the one immutable receipt reference assigned to a registered till. */
export const RECEIPT_NO_RE = /^[A-Z0-9]{2,8}-\d{2,4}-A-\d{8}-\d{4,6}$/;

export function isReceiptNo(value: unknown): value is string {
  return typeof value === "string" && RECEIPT_NO_RE.test(value);
}
