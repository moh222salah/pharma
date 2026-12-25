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

async function flushBackgroundSales() {
  const database = await openPharmaDb();
  try {
    const read = database.transaction("outbox", "readonly");
    const queued = await idbRequest(read.objectStore("outbox").getAll());
    const sales = queued
      .filter((sale) => sale && sale.status !== "synced" && sale.op_id && Number.isInteger(sale.seq))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

    let retryNeeded = false;
    for (let offset = 0; offset < sales.length; offset += 50) {
      const batch = sales.slice(offset, offset + 50);
      const device = batch[0]?.device_id;
      if (!device) throw new Error("Offline sale is missing its device identity");

      const response = await fetch("/api/sync/push", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          device_id: device,
          ops: batch.map((sale) => {
            const { op_id, seq, type, ...payload } = sale;
            return { op_id, seq, type: "sale", occurred_at: sale.created_at, payload };
          }),
        }),
      });
      if (!response.ok) throw new Error("Offline sale sync returned HTTP " + response.status);

      const body = await response.json();
      if (!Array.isArray(body.results)) throw new Error("Offline sale sync returned no acknowledgements");
      const byId = new Map(body.results.map((result) => [result.op_id, result]));
      const acknowledged = [];
      for (const sale of batch) {
        const result = byId.get(sale.op_id);
        if (result?.status === "applied" || result?.status === "duplicate") {
          acknowledged.push(sale.client_id);
        } else if (result?.status === "retry" || !result) {
          retryNeeded = true;
        } else if (result?.status === "exception") {
          // Keep rejected work in the durable outbox for foreground diagnosis and recovery.
          await notifyPharmaClients("pharma:sync-attention");
        }
      }

      if (acknowledged.length) {
        const write = database.transaction("outbox", "readwrite");
        const store = write.objectStore("outbox");
        for (const clientId of acknowledged) store.delete(clientId);
        await new Promise((resolve, reject) => {
          write.oncomplete = () => resolve();
          write.onerror = () => reject(write.error || new Error("Could not acknowledge offline sales"));
          write.onabort = () => reject(write.error || new Error("Offline sale acknowledgement aborted"));
        });
      }
    }

    await notifyPharmaClients("pharma:sync-complete");
    if (retryNeeded) throw new Error("Some offline sales need another sync attempt");
  } finally {
    database.close();
  }
}

self.addEventListener("sync", (event) => {
  if (event.tag === "pharma-outbox") {
    event.waitUntil(flushBackgroundSales());
  }
});
