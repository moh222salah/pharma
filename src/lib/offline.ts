"use client";

import { openDB, type IDBPDatabase } from "idb";
import type { Catalog, PendingSale } from "./types";
import { deviceId } from "./device";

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
  const transaction = d.transaction("meta", "readwrite");
  const current = ((await transaction.store.get("seq")) as number) ?? 0;
  const next = current + 1;
  await transaction.store.put(next, "seq");
  await transaction.done;
  return next;
}

function announceQueuedOperation() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("pharma:queued"));
  }
}

async function requestBackgroundSync() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.ready as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    await registration.sync?.register("pharma-outbox");
  } catch {
    // The foreground sync coordinator remains the fallback where Background Sync is unavailable.
  }
}

export async function queueSale(sale: PendingSale) {
  const d = await db();
  await d.put("outbox", {
    ...sale,
    device_id: sale.device_id ?? deviceId(),
    op_id: sale.op_id ?? crypto.randomUUID(),
    seq: sale.seq ?? (await nextSeq()),
    type: "sale",
  });
  // Persist first; background registration must never delay or undo a completed offline sale.
  void requestBackgroundSync();
  announceQueuedOperation();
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

export async function pendingCount(): Promise<number> {
  const sales = await listOutbox();
  const ops = await listReturns();
  return sales.filter((s) => s.status !== "synced").length + ops.length;
}

export async function queueShiftClose(payload: any) {
  const d = await db();
  await d.put("returns", {
    ...payload, device_id: payload.device_id ?? deviceId(), status: "pending", op: "shift.close", type: "shift.close",
    op_id: payload.op_id ?? crypto.randomUUID(), seq: await nextSeq(),
    queued_at: new Date().toISOString(),
  });
  void requestBackgroundSync();
  announceQueuedOperation();
}

export async function queueCashMove(payload: any) {
  const d = await db();
  await d.put("returns", {
    ...payload, device_id: payload.device_id ?? deviceId(), status: "pending", op: "cash", type: "cash.move",
    op_id: payload.op_id ?? crypto.randomUUID(), seq: await nextSeq(),
    queued_at: new Date().toISOString(),
  });
  void requestBackgroundSync();
  announceQueuedOperation();
}

export async function queueReturn(payload: any) {
  const d = await db();
  await d.put("returns", {
    ...payload, device_id: payload.device_id ?? deviceId(), status: "pending", op: "return", type: "return",
    op_id: payload.op_id ?? crypto.randomUUID(), seq: await nextSeq(),
    queued_at: new Date().toISOString(),
  });
  void requestBackgroundSync();
  announceQueuedOperation();
}

export async function listReturns(): Promise<any[]> {
  const d = await db();
  const all = (await d.getAll("returns")) as any[];
  // Drawer movements and the shift close must reach the server in the order they happened.
  return all.sort((a, b) => String(a.queued_at ?? "").localeCompare(String(b.queued_at ?? "")));
}

export async function patchReturn(clientId: string, patch: Record<string, unknown>) {
  const d = await db();
  const existing = (await d.get("returns", clientId)) as Record<string, unknown> | undefined;
  if (!existing) return;
  await d.put("returns", { ...existing, ...patch });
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
