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
  return all.filter((s) => s.status !== "synced").length;
}

export async function queueShiftClose(payload: any) {
  const d = await db();
  await d.put("returns", { ...payload, kind: "shift.close" });
}

export async function queueCashMove(payload: any) {
  const d = await db();
  await d.put("returns", { ...payload, kind: "cash" });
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

export async function setMeta(key: string, value: unknown) {
  const d = await db();
  await d.put("meta", value, key);
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const d = await db();
  return ((await d.get("meta", key)) as T) ?? null;
}
