"use client";

import type { Catalog, PendingSale } from "./types";
import { listOutbox, patchSale, queueReturn, listReturns, dropReturn, saveCatalog } from "./offline";

export type SyncResult = { synced: number; pending: number; failed: number; unauthorized: boolean };

async function postJson(url: string, body: unknown): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
}

/** Push every queued sale and return, oldest first. Network errors stop the run and leave items queued. */
export async function flushOutbox(): Promise<SyncResult> {
  const sales = (await listOutbox()).filter((s) => s.status !== "synced");
  const returns = await listReturns();
  let synced = 0;
  let failed = 0;
  let unauthorized = false;

  for (const sale of sales) {
    try {
      const res = await postJson("/api/sales", sale);
      if (res.status === 401) { unauthorized = true; break; }
      if (res.ok) {
        const data = await res.json();
        await patchSale(sale.client_id, { status: "synced", server_id: data.sale_id, error: undefined });
        synced += 1;
      } else if (res.status >= 500) {
        break; // server trouble: keep queued, retry later
      } else {
        const data = await res.json().catch(() => ({}));
        await patchSale(sale.client_id, { status: "conflict", error: data.error ?? `http_${res.status}`, attempts: sale.attempts + 1 });
        failed += 1;
      }
    } catch {
      break; // offline again
    }
  }

  for (const ret of returns) {
    try {
      const url = ret.kind === "shift.close" ? "/api/shifts" : ret.kind === "cash" ? "/api/cash" : "/api/returns";
      const res = await postJson(url, ret);
      if (res.status === 401) { unauthorized = true; break; }
      if (res.ok || res.status === 400) await dropReturn(ret.client_id);
      else break;
    } catch {
      break;
    }
  }

  const pending = (await listOutbox()).filter((s) => s.status !== "synced").length;
  return { synced, pending, failed, unauthorized };
}

export async function refreshCatalog(branchId: string): Promise<Catalog | null> {
  try {
    const res = await fetch(`/api/bootstrap?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as Catalog;
    if (!Array.isArray(data.products)) return null;
    await saveCatalog(branchId, data);
    return data;
  } catch {
    return null;
  }
}

export function saleTotals(sale: PendingSale) {
  return { total: sale.total, count: 1 };
}
