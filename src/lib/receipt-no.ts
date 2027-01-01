"use client";

import { orgKey } from "@/lib/tenant-storage";

/* The number a sale carries, and the only place its shape is written down.

   PH-B1-26122026-001: the pharmacy's short code, the branch's short code, the Cairo day, and that
   branch's count for the day. The real number is taken by the database when the payment sheet
   opens (see src/lib/invoice-no.ts) so two tills can never take the same one and the sheet, the
   sales list and the paper cannot disagree. This file keeps the shape and a local fallback for the
   one case the server cannot answer: a sale rung up with no connection. That number is provisional
   and the commit replaces it with the branch's own. */

const COUNTER_PREFIX = "pharma-invoice-counter:";

function dayStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}${p(d.getMonth() + 1)}${d.getFullYear()}`;
}

/** A number for an offline sale: same shape, counted on this device, replaced at commit. */
export function nextReceiptNo(pharmacy = "PH", branch = "B1", now: Date = new Date()): string {
  const day = dayStamp(now);
  const key = orgKey(`${COUNTER_PREFIX}${branch}:${day}`);
  let current = 0;
  if (typeof window !== "undefined") current = Number(window.localStorage.getItem(key) ?? "0") || 0;
  const next = current + 1;
  if (typeof window !== "undefined") window.localStorage.setItem(key, String(next));
  return `${pharmacy}-${branch}-${day}-${String(next).padStart(3, "0")}`;
}

/** What the server accepts from a cashier: the shape above and nothing else. */
export const RECEIPT_NO_RE = /^[A-Z0-9]{2,6}-[A-Z0-9]{1,8}-\d{8}-\d{3,6}$/;
