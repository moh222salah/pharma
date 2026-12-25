/* pharma service worker: app shell + static assets, so the till keeps working offline */
const VERSION = "pharma-v1";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(PAGE_CACHE).then((c) => c.addAll(["/en/login", "/en/pos", "/en/shifts", "/ar/login", "/ar/pos", "/ar/shifts"]).catch(() => {})));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(request);
        if (res.ok) {
          const cache = await caches.open(PAGE_CACHE);
          cache.put(request, res.clone());
        }
        return res;
      } catch {
        const cache = await caches.open(PAGE_CACHE);
        const hit = await cache.match(request);
        if (hit) return hit;
        const fallback = await cache.match("/ar/login");
        if (fallback) return fallback;
        return new Response("<h1>Offline</h1>", { headers: { "Content-Type": "text/html; charset=utf-8" }, status: 503 });
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        return new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } });
      }
    })());
  }
});


// Best-effort background delivery for browsers that implement the Background Sync API.
// The IndexedDB outbox remains the source of truth; only server acknowledgements remove sales.
function idbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
  });
}

function openPharmaDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("pharma-offline", 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open offline database"));
    request.onblocked = () => reject(new Error("Offline database upgrade is blocked"));
  });
}

async function notifyPharmaClients(type) {
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of clients) client.postMessage({ type });
}

async function flushBackgroundOutbox() {
  const database = await openPharmaDb();
  try {
    const salesRead = database.transaction("outbox", "readonly");
    const sales = await idbRequest(salesRead.objectStore("outbox").getAll());
    const otherRead = database.transaction("returns", "readonly");
    const otherOperations = await idbRequest(otherRead.objectStore("returns").getAll());
    const metaRead = database.transaction("meta", "readonly");
    const storedDeviceId = await idbRequest(metaRead.objectStore("meta").get("device_id"));

    const work = [
      ...sales
        .filter((item) => item && item.status !== "synced" && item.status !== "conflict" && item.op_id && Number.isInteger(item.seq))
        .map((record) => ({ kind: "sale", record, clientId: record.client_id, type: "sale", occurredAt: record.created_at })),
      ...otherOperations
        .filter((item) => item && item.status !== "exception" && item.op_id && Number.isInteger(item.seq))
        .map((record) => ({ kind: "other", record, clientId: record.client_id, type: record.type, occurredAt: record.queued_at })),
    ].sort((a, b) => {
      const weight = (item) => item.type === "return" ? 1 : 0;
      return weight(a) - weight(b) || a.record.seq - b.record.seq;
    });

    let retryNeeded = false;
    let attentionNeeded = false;
    for (let offset = 0; offset < work.length; offset += 50) {
      const batch = work.slice(offset, offset + 50);
      const device = storedDeviceId || batch.find((item) => item.record.device_id)?.record.device_id;
      if (!device) throw new Error("Offline operation is missing its device identity");

      const response = await fetch("/api/sync/push", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          device_id: device,
          ops: batch.map((item) => {
            if (item.kind === "sale") {
              const { op_id, seq, type, ...payload } = item.record;
              return { op_id, seq, type: "sale", occurred_at: item.occurredAt, payload };
            }
            return {
              op_id: item.record.op_id,
              seq: item.record.seq,
              type: item.type,
              occurred_at: item.occurredAt,
              payload: item.record,
            };
          }),
        }),
      });
      if (!response.ok) throw new Error("Offline operation sync returned HTTP " + response.status);

      const body = await response.json();
      if (!Array.isArray(body.results)) throw new Error("Offline operation sync returned no acknowledgements");
      const byId = new Map(body.results.map((result) => [result.op_id, result]));
      const write = database.transaction(["outbox", "returns"], "readwrite");
      const salesStore = write.objectStore("outbox");
      const otherStore = write.objectStore("returns");

      for (const item of batch) {
        const result = byId.get(item.record.op_id);
        if (result?.status === "applied" || result?.status === "duplicate") {
          if (item.kind === "sale") salesStore.delete(item.clientId);
          else otherStore.delete(item.clientId);
        } else if (result?.status === "exception") {
          const rejected = { ...item.record, status: item.kind === "sale" ? "conflict" : "exception", error: result.code || "rejected" };
          if (item.kind === "sale") salesStore.put(rejected);
          else otherStore.put(rejected);
          attentionNeeded = true;
        } else {
          retryNeeded = true;
        }
      }

      await new Promise((resolve, reject) => {
        write.oncomplete = () => resolve();
        write.onerror = () => reject(write.error || new Error("Could not update offline operation queue"));
        write.onabort = () => reject(write.error || new Error("Offline operation queue update aborted"));
      });
    }

    if (attentionNeeded) await notifyPharmaClients("pharma:sync-attention");
    await notifyPharmaClients("pharma:sync-complete");
    if (retryNeeded) throw new Error("Some offline operations need another sync attempt");
  } finally {
    database.close();
  }
}

self.addEventListener("sync", (event) => {
  if (event.tag === "pharma-outbox") {
    event.waitUntil(flushBackgroundOutbox());
  }
});
