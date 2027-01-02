"use client";

import { openDB, type IDBPDatabase } from "idb";
import type { Catalog, PendingSale } from "./types";
import { orgScope } from "./org-scope";

const DB_NAME = "pharma-offline";
const VERSION = 1;

let cached: Promise<IDBPDatabase> | null = null;
let cachedName = "";

function db(): Promise<IDBPDatabase> {
  const name = `${DB_NAME}${orgScope()}`;
  if (!cached || cachedName !== name) {
    cachedName = name;
    cached = openDB(name, VERSION, {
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
  const t = d.transaction("meta", "readwrite");
  const current = ((await t.store.get("seq")) as number) ?? 0;
  // Never below the clock in seconds: a device whose storage was cleared keeps its id on the
  // server, and counting from 1 again would be refused as already used.
  const next = Math.max(current + 1, Math.floor(Date.now() / 1000));
  await t.store.put(next, "seq");
  await t.done;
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
  return sales.filter((s) => s.status !== "synced" && s.status !== "needs_attention").length
    + ops.filter((o) => o.status !== "needs_attention").length;
}

export type StuckOp = {
  client_id: string; type: string; at: string; total?: number;
  refused: boolean; error?: string;
};

/** Everything the server has not accepted yet, with the reason it last gave. */
export async function unsentOps(): Promise<StuckOp[]> {
  const sales = (await listOutbox()).filter((s) => s.status !== "synced").map((s) => ({
    client_id: s.client_id, type: "sale", at: s.created_at, total: s.total,
    refused: s.status === "needs_attention", error: s.last_error,
  }));
  const ops = (await listReturns()).map((o) => ({
    client_id: o.client_id as string, type: (o.type ?? "return") as string, at: o.queued_at as string,
    total: o.amount as number | undefined, refused: o.status === "needs_attention", error: o.last_error as string | undefined,
  }));
  return [...sales, ...ops].sort((a, b) => a.at.localeCompare(b.at));
}

export async function patchReturn(clientId: string, patch: Record<string, unknown>) {
  const d = await db();
  const existing = await d.get("returns", clientId);
  if (existing) await d.put("returns", { ...existing, ...patch });
}

/** Sales the server refused. They stay on the device, visible, until a person deals with them. */
export async function failedSales(): Promise<PendingSale[]> {
  const all = await listOutbox();
  return all.filter((s) => s.status === "needs_attention");
}

/** A sale queued by an older till may name a batch its role cannot choose; the server then
    allocates the earliest itself. */
export const withoutBatches = (sale: PendingSale): PendingSale["lines"] =>
  sale.lines.map((l) => ({ ...l, batch_id: null }));

/** Send an op again under a fresh op id: a refused one is already recorded as refused on the
    server, so reusing its id would only be answered with the same refusal. A sale refused for its
    drawer moves to the shift that is open now. */
export async function retryOp(clientId: string): Promise<"ok" | "no_shift"> {
  const d = await db();
  const sale = (await d.get("outbox", clientId)) as PendingSale | undefined;
  const fresh = { status: "pending" as const, last_error: undefined, attempts: 0 };
  if (sale) {
    const move: Partial<PendingSale> = {};
    if (sale.last_error === "batch_choice_forbidden") move.lines = withoutBatches(sale);
    // A sale parked for any reason still has to sit in a drawer that is open now: the shift it was
    // rung in may have closed while it waited. This asks for the current shift every time, not only
    // when the last error mentioned one, so a person's single tap is enough to put it back on the
    // books. With no open shift it stays parked and the screen says why.
    const res = await fetch("/api/shifts", { cache: "no-store" }).catch(() => null);
    const current = res?.ok ? (await res.json()).current : null;
    if (!current || current.branch_id !== sale.branch_id) return "no_shift";
    move.shift_id = current.id;
    // A refused op gets a new identity; one still waiting keeps its own, so it cannot run twice.
    const identity = sale.status === "needs_attention" ? { op_id: crypto.randomUUID(), seq: await nextSeq() } : {};
    await d.put("outbox", { ...sale, ...move, ...fresh, ...identity });
    return "ok";
  }
  const op = await d.get("returns", clientId);
  if (op) {
    const identity = op.status === "needs_attention" ? { op_id: crypto.randomUUID(), seq: await nextSeq() } : {};
    await d.put("returns", { ...op, ...fresh, ...identity });
  }
  return "ok";
}

export const retrySale = retryOp;

/** Remove a refused op for good. Only a person decides this, never the sync. */
export async function discardOp(clientId: string) {
  await deleteOutbox(clientId);
  await dropReturn(clientId);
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
