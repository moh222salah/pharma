"use client";

import type { Catalog, PendingSale } from "./types";
import { deleteOutbox, dropReturn, failedOperationsCount, getInstallationId, getMeta, listOutbox, listReturns, loadCatalog, patchReturn, patchSale, pendingCount as pendingInQueue, saveCatalog, setMeta } from "./offline";
import { deviceId } from "./device";

export type SyncResult = { synced: number; pending: number; failed: number; unauthorized: boolean; refused?: number };

type OpResult = { op_id: string; status: "applied" | "duplicate" | "exception" | "retry"; code?: string; ref?: string };

function opEnvelope(sale: PendingSale) {
  const { op_id, seq, type, ...payload } = sale;
  return { op_id: op_id!, seq: seq!, type: "sale", occurred_at: sale.created_at, payload };
}

/**
 * Push the device's queue through the sync endpoint in batches, then drop each op
 * from the outbox only once the server has acked it. Anything the server asks to
 * retry stays queued.
 */
export async function flushOutbox(): Promise<SyncResult> {
  const sales = (await listOutbox()).filter((s) => s.status !== "synced" && s.status !== "needs_attention");
  const others = (await listReturns()).filter((op) => op.status !== "needs_attention");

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
        // A refusal is not a sync. The sale stays on the device, marked, until a person fixes it:
        // dropping it here would tell the cashier the money landed when it did not.
        if (item.kind === "sale") await patchSale(item.client_id, { status: "needs_attention", last_error: result.code ?? "refused" });
        else await patchReturn(item.client_id, { status: "needs_attention", last_error: result.code ?? "refused" });
        failed += 1;
      }
    }
  }

  const pending = await pendingInQueue();
  const refused = await failedOperationsCount();
  return { synced, pending, failed, unauthorized, refused };
}

/** Pull changes using a branch-scoped cursor and merge them into the local catalogue. */
export async function pullChanges(branchId: string): Promise<Catalog | null> {
  const cursorKey = `pull_cursor:${branchId}`;
  const cursor = await getMeta<string>(cursorKey);
  try {
    const res = await fetch(`/api/sync/pull?branch_id=${encodeURIComponent(branchId)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    const cached = await loadCatalog(branchId);
    if (!cached) return null;

    const products = new Map<string, Catalog["products"][number]>(cached.products.map((product) => [product.id, product] as const));
    for (const row of Array.isArray(data.products) ? data.products : []) {
      const previous = products.get(String(row.id));
      const batches = Array.isArray(row.batches)
        ? row.batches.map((batch: any) => ({ ...batch, qty_on_hand: Number(batch.qty_on_hand ?? 0) }))
        : previous?.batches ?? [];
      const stock = batches.reduce((sum: number, batch: any) => sum + (batch.expired ? 0 : Number(batch.qty_on_hand ?? 0)), 0);
      const expiredQty = batches.reduce((sum: number, batch: any) => sum + (batch.expired ? Number(batch.qty_on_hand ?? 0) : 0), 0);
      products.set(String(row.id), {
        ...(previous ?? {
          id: String(row.id), sku: String(row.sku ?? ""), barcode: row.barcode ?? null,
          name_ar: String(row.name_ar ?? ""), name_en: String(row.name_en ?? ""),
          form: null, unit: null, min_stock: 0, category: null, favourite: false,
          price: 0, stock: 0, expired_qty: 0, batches: [],
        }),
        sku: String(row.sku ?? previous?.sku ?? ""),
        barcode: row.barcode ?? previous?.barcode ?? null,
        name_ar: String(row.name_ar ?? previous?.name_ar ?? ""),
        name_en: String(row.name_en ?? previous?.name_en ?? ""),
        tax_rate: Number(row.tax_rate ?? previous?.tax_rate ?? 0),
        price: Number(row.price ?? previous?.price ?? 0),
        batches,
        stock,
        expired_qty: expiredQty,
      });
    }

    const updated: Catalog = {
      ...cached,
      products: [...products.values()],
      customers: Array.isArray(data.customers) ? data.customers : cached.customers,
      fetched_at: data.cursor ?? cached.fetched_at,
    };
    await saveCatalog(branchId, updated);
    if (data.cursor) await setMeta(cursorKey, data.cursor);
    return updated;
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

    // Device codes are provisioned once online and cached with the branch catalogue for offline use.
    const installationId = await getInstallationId();
    data.installation_id = installationId;
    const registration = await fetch("/api/devices/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branch_id: branchId, device_id: deviceId(), installation_id: installationId }),
      cache: "no-store",
    });
    if (registration.ok) {
      const registered = await registration.json();
      data.device_code = String(registered.device_code ?? "");
    } else {
      const cached = await loadCatalog(branchId);
      if (cached?.installation_id === installationId && cached.device_code) data.device_code = cached.device_code;
    }

    await saveCatalog(branchId, data);
    return (await pullChanges(branchId)) ?? data;
  } catch {
    return null;
  }
}
