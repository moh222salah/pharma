"use client";

/* One number for a sale, made on the cashier itself before the money is taken.

   The shape is branch, cashier, series, day, counter: MOH-01-A-20261225-0007. It is built here,
   not on the server, so it exists the instant the cashier opens the payment step, with no round
   trip and no connection. The cashier's code is part of the number, so two tills can count their
   own days without ever agreeing on anything, and the day is in the number, so the counter can
   start again tomorrow without repeating today. The counter lives in this browser's storage: it
   survives a reload, a restart and a reconnect, and a sale synced twice carries the same number
   because the number travels with the sale. */

const CODE_KEY = "pharma-device-code";
const COUNTER_PREFIX = "pharma-ref-counter:";

/** This cashier's own two-digit code, kept locally: the first cashier here is 01. */
export function deviceCode(): string {
  if (typeof window === "undefined") return "01";
  let code = window.localStorage.getItem(CODE_KEY);
  if (!code) {
    code = "01";
    window.localStorage.setItem(CODE_KEY, code);
  }
  return code;
}

function dayStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/** The next number for this cashier. Called once when the payment step opens, never again for that
    sale, so the number on the screen is the number on the paper. */
export function nextReceiptNo(branchCode = "MOH", now: Date = new Date()): string {
  const day = dayStamp(now);
  const code = deviceCode();
  const key = `${COUNTER_PREFIX}${code}:${day}`;
  let current = 0;
  if (typeof window !== "undefined") current = Number(window.localStorage.getItem(key) ?? "0") || 0;
  const next = current + 1;
  if (typeof window !== "undefined") window.localStorage.setItem(key, String(next));
  return `${branchCode}-${code}-A-${day}-${String(next).padStart(4, "0")}`;
}

/** What the server accepts from a cashier: the shape above and nothing else. */
export const RECEIPT_NO_RE = /^[A-Z0-9]{2,8}-\d{2}-[A-Z]-\d{8}-\d{4,6}$/;
