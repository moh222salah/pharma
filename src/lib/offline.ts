"use client";

import { openDB, type IDBPDatabase } from "idb";
import type { Catalog, PendingSale } from "./types";

const DB_NAME = "pharma-offline";
const VERSION = 1;

let cached: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!cached) {
    cached = openDB(DB_NAME, VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains("catalog")) d.createObjectStore("catalog");
        if (!d.objectStoreNames.contains("outbox")) d.createObjectStore("outbox", { keyPath: "client_id" });
        if (!d.objectStoreNames.contains("returns")) d.createObjectStore("returns", { keyPath: "client_id" });
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
      },
    });
  }
  return cached;
}

/** Stable per-browser installation identity. It lives in IndexedDB so clearing localStorage
 * cannot accidentally reuse this till's daily receipt counter under the same device code. */
export async function getInstallationId(): Promise<string> {
  const d = await db();
  const tx = d.transaction("meta", "readwrite");
  const meta = tx.objectStore("meta");
  let id = String((await meta.get("installation_id")) ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    id = crypto.randomUUID();
    await meta.put(id, "installation_id");
  }
  await tx.done;
  return id;
}

/** Reserve a human-readable receipt reference at the first cart item, atomically across tabs. */
export async function reserveReceiptNo(input: {
  branchId: string; branchCode: string; deviceCode: string; installationId: string; now?: Date;
}): Promise<string> {
  const branchCode = input.branchCode.trim().toUpperCase();
  const deviceCode = input.deviceCode.trim();
  if (!/^[A-Z0-9]{2,8}$/.test(branchCode) || !/^\d{2,4}$/.test(deviceCode)) {
    throw new Error("receipt_device_not_registered");
  }
  const now = input.now ?? new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = part("year") + part("month") + part("day");
  const key = `receipt_seq:${input.branchId}:${input.installationId}:${day}`;
  const d = await db();
  const tx = d.transaction("meta", "readwrite");
  const meta = tx.objectStore("meta");
  const currentValue = Number((await meta.get(key)) ?? 0);
  const current = Number.isSafeInteger(currentValue) && currentValue >= 0 ? currentValue : 0;
  const next = current + 1;
  if (next > 999999) { await tx.done; throw new Error("receipt_daily_sequence_exhausted"); }
  await meta.put(next, key);
  await tx.done;
  return `${branchCode}-${deviceCode}-A-${day}-${String(next).padStart(4, "0")}`;
}

export async function saveCatalog(branchId: string, catalog: Catalog) {
  const d = await db();
  await d.put("catalog", catalog, branchId);
}

export async function loadCatalog(branchId: string): Promise<Catalog | null> {
  const d = await db();
  return ((await d.get("catalog", branchId)) as Catalog) ?? null;
}

/**
 * Allocate a sequence and persist its operation in one IndexedDB transaction.
 * IndexedDB serializes read-write transactions for the same stores across tabs,
 * preventing two cashier tabs from claiming the same device sequence.
 */
async function enqueueRecord(storeName: "outbox" | "returns", record: Record<string, any>) {
  const d = await db();
  const tx = d.transaction(["meta", storeName], "readwrite");
  const meta = tx.objectStore("meta");
  const currentValue = Number((await meta.get("seq")) ?? 0);
  const current = Number.isSafeInteger(currentValue) && currentValue >= 0 ? currentValue : 0;
  const supplied = Number(record.seq);
  const seq = Number.isSafeInteger(supplied) && supplied > 0 ? supplied : current + 1;

  if (!Number.isSafeInteger(seq) || seq <= 0) {
    throw new Error("offline_sequence_exhausted");
  }

  if (seq > current) await meta.put(seq, "seq");
  await tx.objectStore(storeName).put({ ...record, seq });
  if (storeName === "outbox" && record.shift_id && record.receipt_no) {
    const key = `shift_receipts:${record.shift_id}`;
    const refs = (await meta.get(key) as string[] | undefined) ?? [];
    if (!refs.includes(String(record.receipt_no))) await meta.put([...refs, String(record.receipt_no)], key);
  }
  await tx.done;
  return seq;
}

/** Monotonic per-device sequence, allocated atomically across browser tabs. */
export async function nextSeq(): Promise<number> {
  const d = await db();
  const tx = d.transaction("meta", "readwrite");
  const meta = tx.objectStore("meta");
  const currentValue = Number((await meta.get("seq")) ?? 0);
  const current = Number.isSafeInteger(currentValue) && currentValue >= 0 ? currentValue : 0;
  const next = current + 1;
  if (!Number.isSafeInteger(next)) {
    throw new Error("offline_sequence_exhausted");
  }
  await meta.put(next, "seq");
  await tx.done;
  return next;
}

export async function queueSale(sale: PendingSale) {
  await enqueueRecord("outbox", {
    ...sale,
    op_id: sale.op_id ?? crypto.randomUUID(),
    type: "sale",
  });
}

export async function deleteOutbox(clientId: string) {
  const d = await db();
  await d.delete("outbox", clientId);
}

export async function listOutbox(): Promise<PendingSale[]> {
  const d = await db();
  const all = (await d.getAll("outbox")) as PendingSale[];
  return all.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function patchSale(clientId: string, patch: Partial<PendingSale>) {
  const d = await db();
  const existing = (await d.get("outbox", clientId)) as PendingSale | undefined;
  if (!existing) return;
  await d.put("outbox", { ...existing, ...patch });
}

/** Keep refused non-sale operations on-device for explicit review instead of deleting them. */
export async function patchReturn(clientId: string, patch: Record<string, unknown>) {
  const d = await db();
  const existing = (await d.get("returns", clientId)) as Record<string, any> | undefined;
  if (!existing) return;
  await d.put("returns", { ...existing, ...patch });
}

/** Count all refused operations so the UI does not hide a failed return or cash movement. */
export async function failedOperationsCount(): Promise<number> {
  const [sales, operations] = await Promise.all([listOutbox(), listReturns()]);
  return sales.filter((s) => s.status === "needs_attention").length
    + operations.filter((op) => op.status === "needs_attention").length;
}

/** Retry a reviewed operation with a new id and sequence; never reuse its refused identity. */
export async function retryReturn(clientId: string) {
  const d = await db();
  const existing = (await d.get("returns", clientId)) as Record<string, any> | undefined;
  if (!existing || existing.status !== "needs_attention") return;
  const { status: _status, last_error: _lastError, op_id: _oldOpId, seq: _oldSeq, ...payload } = existing;
  await enqueueRecord("returns", {
    ...payload,
    status: "pending",
    op_id: crypto.randomUUID(),
    queued_at: new Date().toISOString(),
  });
}

/** What is still waiting to be sent. A sale the server refused is not waiting: it is parked
    until the cashier corrects it, and counting it as pending would promise a sync that will
    never happen. */
export async function pendingCount(): Promise<number> {
  const sales = await listOutbox();
  const ops = await listReturns();
  return sales.filter((s) => s.status !== "synced" && s.status !== "needs_attention").length
    + ops.filter((op) => op.status !== "needs_attention").length;
}

/** Sales the server refused. They stay on the device, visible, until a person deals with them. */
export async function failedSales(): Promise<PendingSale[]> {
  const all = await listOutbox();
  return all.filter((s) => s.status === "needs_attention");
}

/** Send a refused sale again under a fresh op id: the old one is already recorded as refused on
    the server, so reusing it would only be answered with the same refusal. */
export async function retrySale(clientId: string) {
  const d = await db();
  const existing = (await d.get("outbox", clientId)) as PendingSale | undefined;
  if (!existing) return;
  await d.put("outbox", { ...existing, status: "pending", last_error: undefined, op_id: crypto.randomUUID(), seq: await nextSeq() });
}

export async function queueShiftClose(payload: any) {
  await enqueueRecord("returns", {
    ...payload,
    op: "shift.close",
    type: "shift.close",
    op_id: payload.op_id ?? crypto.randomUUID(),
    queued_at: new Date().toISOString(),
  });
}

export async function queueCashMove(payload: any) {
  await enqueueRecord("returns", {
    ...payload,
    op: "cash",
    type: "cash.move",
    op_id: payload.op_id ?? crypto.randomUUID(),
    queued_at: new Date().toISOString(),
  });
}

export async function queueReturn(payload: any) {
  await enqueueRecord("returns", {
    ...payload,
    op: "return",
    type: "return",
    op_id: payload.op_id ?? crypto.randomUUID(),
    queued_at: new Date().toISOString(),
  });
}

export async function listReturns(): Promise<any[]> {
  const d = await db();
  const all = (await d.getAll("returns")) as any[];
  // Drawer movements and the shift close must reach the server in the order they happened.
  return all.sort((a, b) => String(a.queued_at ?? "").localeCompare(String(b.queued_at ?? "")));
}

export async function dropReturn(clientId: string) {
  const d = await db();
  await d.delete("returns", clientId);
}

/** Receipt references remain available locally for an offline shift-close report after sales sync. */
export async function listShiftReceipts(shiftId: string): Promise<string[]> {
  const d = await db();
  return ((await d.get("meta", `shift_receipts:${shiftId}`)) as string[] | undefined) ?? [];
}

export async function setMeta(key: string, value: unknown) {
  const d = await db();
  await d.put("meta", value, key);
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const d = await db();
  return ((await d.get("meta", key)) as T) ?? null;
}
