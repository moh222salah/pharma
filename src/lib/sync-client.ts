"use client";

import type { Catalog, PendingSale } from "./types";
import { deleteOutbox, dropReturn, getMeta, listOutbox, listReturns, patchReturn, patchSale, pendingCount as pendingInQueue, retryOp, saveCatalog, setMeta, unsentOps } from "./offline";
import { deviceId } from "./device";

export type SyncResult = { synced: number; pending: number; failed: number; unauthorized: boolean; refused?: number };

type OpResult = { op_id: string; status: "applied" | "duplicate" | "exception" | "retry"; code?: string; detail?: string; ref?: string };

function opEnvelope(sale: PendingSale) {
  const { op_id, seq, type, ...payload } = sale;
  return { op_id: op_id!, seq: seq!, type: "sale", occurred_at: sale.created_at, payload };
}

/**
 * Push the device's queue through the sync endpoint in batches, then drop each op
 * from the outbox only once the server has acked it. Anything the server asks to
 * retry stays queued.
 */
let running: Promise<SyncResult> | null = null;

/** One drain at a time, in this tab and across tabs: the engine, the till and the badge all ask. */
export function flushOutbox(): Promise<SyncResult> {
  // A caller that arrives mid-drain gets a second pass after it, so what it just queued is sent.
  const after = running?.catch(() => null) ?? Promise.resolve(null);
  const next: Promise<SyncResult> = after.then((): Promise<SyncResult> =>
    typeof navigator !== "undefined" && navigator.locks
      ? (navigator.locks.request("pharma-sync", drainOnce) as unknown as Promise<SyncResult>)
      : drainOnce());
  running = next;
  return next;
}

/** A server fault on the same op this many times parks it for a person to look at. */
const MAX_ATTEMPTS = 20;

async function drainOnce(): Promise<SyncResult> {
  const sales = (await listOutbox()).filter((s) => s.status !== "synced" && s.status !== "needs_attention");
  const others = (await listReturns()).filter((o) => o.status !== "needs_attention");

  type Item = { kind: "sale" | "other"; attempts?: number; client_id: string; env: { op_id: string; seq: number; type: string; occurred_at: string; payload: unknown } };
  const ops: Item[] = [
    ...sales.map<Item>((s) => ({ kind: "sale", client_id: s.client_id, attempts: s.attempts, env: opEnvelope(s) })),
    ...others.map<Item>((o) => ({
      kind: "other",
      client_id: o.client_id,
      attempts: o.attempts,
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
      } else {
        // Nothing is ever dropped here: a refused op is parked with its reason, a retried one
        // stays queued and remembers what the server last said.
        const attempts = (item.attempts ?? 0) + (result.code === "server_error" ? 1 : 0);
        const refused = result.status === "exception" || attempts >= MAX_ATTEMPTS;
        const patch = { last_error: result.detail ? `${result.code}:${result.detail}` : result.code ?? "refused", attempts, status: refused ? "needs_attention" as const : "pending" as const };
        if (item.kind === "sale") await patchSale(item.client_id, patch);
        // This one has a safe answer that needs no person: drop the batch names and send again.
        // It cannot loop, because the resent sale names no batch.
        if (item.kind === "sale" && result.code === "batch_choice_forbidden") {
          await retryOp(item.client_id);
          window.dispatchEvent(new CustomEvent("pharma:queued"));
          continue;
        }
        else await patchReturn(item.client_id, patch);
        if (refused) failed += 1;
      }
    }
  }

  const pending = await pendingInQueue();
  const refused = (await unsentOps()).filter((o) => o.refused).length;
  return { synced, pending, failed, unauthorized, refused };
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
