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

export async function saveCatalog(branchId: string, catalog: Catalog) {
  const d = await db();
  await d.put("catalog", catalog, branchId);
}

export async function loadCatalog(branchId: string): Promise<Catalog | null> {
  const d = await db();
  return ((await d.get("catalog", branchId)) as Catalog) ?? null;
}

/** Monotonic per-device sequence: the server keeps (device_id, seq) unique. */
export async function nextSeq(): Promise<number> {
  const d = await db();
  const current = ((await d.get("meta", "seq")) as number) ?? 0;
  const next = current + 1;
  await d.put("meta", next, "seq");
  return next;
}

export async function queueSale(sale: PendingSale) {
  const d = await db();
  await d.put("outbox", {
    ...sale,
    op_id: sale.op_id ?? crypto.randomUUID(),
    seq: sale.seq ?? (await nextSeq()),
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

/** What is still waiting to be sent. A sale the server refused is not waiting: it is parked
    until the cashier corrects it, and counting it as pending would promise a sync that will
    never happen. */
export async function pendingCount(): Promise<number> {
  const sales = await listOutbox();
  const ops = await listReturns();
  return sales.filter((s) => s.status !== "synced" && s.status !== "needs_attention").length + ops.length;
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
  const d = await db();
  await d.put("returns", {
    ...payload, op: "shift.close", type: "shift.close",
    op_id: payload.op_id ?? crypto.randomUUID(), seq: await nextSeq(),
    queued_at: new Date().toISOString(),
  });
}

export async function queueCashMove(payload: any) {
  const d = await db();
  await d.put("returns", {
    ...payload, op: "cash", type: "cash.move",
    op_id: payload.op_id ?? crypto.randomUUID(), seq: await nextSeq(),
    queued_at: new Date().toISOString(),
  });
}

export async function queueReturn(payload: any) {
  const d = await db();
  await d.put("returns", {
    ...payload, op: "return", type: "return",
    op_id: payload.op_id ?? crypto.randomUUID(), seq: await nextSeq(),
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

export async function setMeta(key: string, value: unknown) {
  const d = await db();
  await d.put("meta", value, key);
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const d = await db();
  return ((await d.get("meta", key)) as T) ?? null;
}
