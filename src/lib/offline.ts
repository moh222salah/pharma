"use client";

import { openDB, type IDBPDatabase } from "idb";
import type { Catalog, PendingSale } from "./types";
import { deviceId as getBrowserDeviceId } from "./device";

const DB_NAME = "pharma-offline";
const VERSION = 2;
const DEVICE_ID_KEY = "device_id";
const DEVICE_SEQ_KEY = "device_seq";

let cached: Promise<IDBPDatabase> | null = null;

export type PendingOperation = {
  op_id: string;
  device_id: string;
  seq: number;
  branch_id: string;
  type: "shift.open" | "shift.close" | "cash.move" | "return" | "count" | "receive";
  occurred_at: string;
  schema_version: 1;
  payload: unknown;
  status: "pending" | "synced" | "conflict";
  attempts: number;
  error?: string;
};

function db(): Promise<IDBPDatabase> {
  if (!cached) {
    cached = openDB(DB_NAME, VERSION, {
      upgrade(d, oldVersion) {
        if (!d.objectStoreNames.contains("catalog")) d.createObjectStore("catalog");
        if (!d.objectStoreNames.contains("outbox")) d.createObjectStore("outbox", { keyPath: "client_id" });
        if (!d.objectStoreNames.contains("returns")) d.createObjectStore("returns", { keyPath: "client_id" });
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
        if (oldVersion < 2 && !d.objectStoreNames.contains("operations")) {
          d.createObjectStore("operations", { keyPath: "op_id" });
        }
      },
    });
  }
  void cached.then(() => requestPersistentStorage()).catch(() => false);
  return cached;
}

/**
 * Ask the browser to protect the local database from best-effort eviction.
 * A false result is surfaced to the caller; it must never be treated as a backup.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("storage" in navigator)) return false;
  try {
    if (navigator.storage.persisted && await navigator.storage.persisted()) return true;
    return navigator.storage.persist ? await navigator.storage.persist() : false;
  } catch {
    return false;
  }
}

export async function isStoragePersistent(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("storage" in navigator) || !navigator.storage.persisted) return false;
  try { return await navigator.storage.persisted(); } catch { return false; }
}

export async function getDeviceIdentity(): Promise<string> {
  const d = await db();
  const existing = await d.get("meta", DEVICE_ID_KEY) as string | undefined;
  if (existing) return existing;
  const created = getBrowserDeviceId();
  const tx = d.transaction("meta", "readwrite");
  const current = await tx.store.get(DEVICE_ID_KEY) as string | undefined;
  const identity = current ?? created;
  if (!current) await tx.store.put(identity, DEVICE_ID_KEY);
  await tx.done;
  return identity;
}

/**
 * Queue a business operation and allocate its device sequence in one IndexedDB
 * transaction. The server must still enforce idempotency on op_id and
 * (device_id, seq); a local sequence is not a distributed lock.
 */
export async function queueOperation(input: {
  branch_id: string;
  type: PendingOperation["type"];
  payload: unknown;
  occurred_at?: string;
}): Promise<PendingOperation> {
  if (!input.branch_id) throw new Error("branch_id_required");
  const d = await db();
  const tx = d.transaction(["meta", "operations"], "readwrite");
  const meta = tx.objectStore("meta");
  const operations = tx.objectStore("operations");
  const device = (await meta.get(DEVICE_ID_KEY)) as string | undefined;
  const operationDeviceId = device ?? getBrowserDeviceId();
  const previous = Number((await meta.get(DEVICE_SEQ_KEY)) ?? 0);
  const seq = previous + 1;
  const operation: PendingOperation = {
    op_id: crypto.randomUUID(),
    device_id: operationDeviceId,
    seq,
    branch_id: input.branch_id,
    type: input.type,
    occurred_at: input.occurred_at ?? new Date().toISOString(),
    schema_version: 1,
    payload: input.payload,
    status: "pending",
    attempts: 0,
  };
  await meta.put(operationDeviceId, DEVICE_ID_KEY);
  await meta.put(seq, DEVICE_SEQ_KEY);
  await operations.put(operation);
  await tx.done;
  return operation;
}

export async function listPendingOperations(): Promise<PendingOperation[]> {
  const d = await db();
  const all = await d.getAll("operations") as PendingOperation[];
  return all
    .filter((operation) => operation.status === "pending")
    .sort((a, b) => a.seq - b.seq);
}

/** Remove an operation only after the server has durably acknowledged its outcome. */
export async function acknowledgeOperation(opId: string): Promise<void> {
  const d = await db();
  await d.delete("operations", opId);
}

export async function patchOperation(opId: string, patch: Partial<PendingOperation>): Promise<void> {
  const d = await db();
  const existing = await d.get("operations", opId) as PendingOperation | undefined;
  if (!existing) return;
  await d.put("operations", { ...existing, ...patch, op_id: existing.op_id, device_id: existing.device_id, seq: existing.seq });
}

export async function saveCatalog(branchId: string, catalog: Catalog) {
  const d = await db();
  await d.put("catalog", catalog, branchId);
}

export async function loadCatalog(branchId: string): Promise<Catalog | null> {
  const d = await db();
  return ((await d.get("catalog", branchId)) as Catalog) ?? null;
}

export async function queueSale(sale: PendingSale) {
  const d = await db();
  await d.put("outbox", sale);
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

export async function pendingCount(): Promise<number> {
  const all = await listOutbox();
  const returns = await listReturns();
  const operations = await listPendingOperations();
  return all.filter((sale) => sale.status !== "synced").length + returns.length + operations.length;
}

export async function queueReturn(payload: any) {
  const d = await db();
  await d.put("returns", payload);
}

export async function listReturns(): Promise<any[]> {
  const d = await db();
  return (await d.getAll("returns")) as any[];
}

export async function dropReturn(clientId: string) {
  const d = await db();
  await d.delete("returns", clientId);
}

export async function patchReturn(clientId: string, patch: Record<string, unknown>) {
  const d = await db();
  const existing = await d.get("returns", clientId) as Record<string, unknown> | undefined;
  if (!existing) return;
  await d.put("returns", { ...existing, ...patch, client_id: clientId });
}

export async function setMeta(key: string, value: unknown) {
  const d = await db();
  await d.put("meta", value, key);
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const d = await db();
  return ((await d.get("meta", key)) as T) ?? null;
}
