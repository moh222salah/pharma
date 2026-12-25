"use client";

import type { Catalog, PendingSale } from "./types";
import { deleteOutbox, dropReturn, getMeta, listOutbox, listReturns, patchReturn, patchSale, saveCatalog, setMeta } from "./offline";
import { deviceId } from "./device";

export type SyncResult = { synced: number; pending: number; retryablePending: number; failed: number; unauthorized: boolean };

type OpResult = { op_id: string; status: "applied" | "duplicate" | "exception" | "retry"; code?: string; ref?: string };

function opEnvelope(sale: PendingSale) {
  const { op_id, seq, type, ...payload } = sale;
  return { op_id: op_id!, seq: seq!, type: "sale", occurred_at: sale.created_at, payload };
}

/**
 * Share one in-flight drain across the POS, header badge, reconnect events and retry timer.
 * This prevents concurrent callers from racing over the same IndexedDB records.
 */
let flushInFlight: Promise<SyncResult> | null = null;

export function flushOutbox(): Promise<SyncResult> {
  if (flushInFlight) return flushInFlight;
  flushInFlight = flushOutboxInternal().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}

/**
 * Push the device's queue through the sync endpoint in batches, then drop each op
 * from the outbox only once the server has acked it. Anything not acknowledged stays queued.
 */
async function flushOutboxInternal(): Promise<SyncResult> {
  const sales = (await listOutbox()).filter((s) => s.status !== "synced" && s.status !== "conflict");
  const others = (await listReturns()).filter((item) => item.status !== "exception");

  type Item = { kind: "sale" | "other"; client_id: string; env: { op_id: string; seq: number; type: string; occurred_at: string; payload: unknown } };
  const ops: Item[] = [
    ...sales.map<Item>((s) => ({ kind: "sale", client_id: s.client_id, env: opEnvelope(s) })),
    ...others.map<Item>((o) => ({
      kind: "other",
      client_id: o.client_id,
      env: { op_id: o.op_id, seq: o.seq, type: o.type ?? "return", occurred_at: o.queued_at, payload: o },
    })),
  ].sort((a, b) => {
    // A return is meaningless before the sale it returns, so every sale goes first and the
    // sequence only decides the order inside each group. Without this a return queued for a
    // sale in the same batch can be applied first and be refused as "sale not found yet".
    const weight = (item: Item) => (item.env.type === "return" ? 1 : 0);
    return weight(a) - weight(b) || a.env.seq - b.env.seq;
  });

  let synced = 0;
  let failed = 0;
  let unauthorized = false;

  for (let i = 0; i < ops.length; i += 50) {
    const batch = ops.slice(i, i + 50);
    let results: OpResult[] = [];
    try {
      const res = await fetch("/api/sync/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ device_id: deviceId(), ops: batch.map((b) => b.env) }),
        cache: "no-store",
      });
      if (res.status === 401) { unauthorized = true; break; }
      if (!res.ok) break; // server trouble: everything stays queued
      const data = await res.json();
      results = data.results ?? [];
    } catch {
      break; // offline again
    }

    for (const item of batch) {
      const result = results.find((r) => r.op_id === item.env.op_id);
      if (!result) continue;
      if (result.status === "applied" || result.status === "duplicate") {
        if (item.kind === "sale") await deleteOutbox(item.client_id);
        else await dropReturn(item.client_id);
        synced += 1;
      } else if (result.status === "exception") {
        // Preserve rejected operations for diagnosis instead of silently discarding them.
        if (item.kind === "other") await patchReturn(item.client_id, { status: "exception", error: result.code ?? "rejected" });
        else await patchSale(item.client_id, { status: "conflict", error: result.code ?? "rejected" });
        failed += 1;
      }
    }
  }

  const remainingSales = (await listOutbox()).filter((s) => s.status !== "synced");
  const remainingOther = await listReturns();
  const pending = remainingSales.length + remainingOther.length;
  const retryablePending = remainingSales.filter((item) => item.status !== "conflict").length + remainingOther.filter((item) => item.status !== "exception").length;
  return { synced, pending, retryablePending, failed, unauthorized };
}

/** Pull what changed since the last pull and fold it into the cached catalogue. */
export async function pullChanges(branchId: string): Promise<Catalog | null> {
  const cursor = await getMeta<string>("pull_cursor");
  try {
    const res = await fetch(`/api/sync/pull?branch_id=${encodeURIComponent(branchId)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.cursor) await setMeta("pull_cursor", data.cursor);
    return null;
  } catch {
    return null;
  }
}

export async function refreshCatalog(branchId: string): Promise<Catalog | null> {
  try {
    const res = await fetch(`/api/bootstrap?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as Catalog;
    if (!Array.isArray(data.products)) return null;
    await saveCatalog(branchId, data);
    await pullChanges(branchId);
    return data;
  } catch {
    return null;
  }
}
