/* Service worker.
   Cached: build assets, icons, and only the screens that are built to work with no connection
   (login, cashier, shifts). Every other screen is network-only, so a shared device never shows
   one person's management pages to the next. Only GET is ever touched. */
const VERSION = "pharma-v3";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_PAGE = /^\/(ar|en)\/(login|pos|shifts)\/?$/;

async function keep(cache, url) {
  const res = await fetch(url, { cache: "reload" });
  // A redirect means the session did not reach that screen: storing it would file the login
  // page under the cashier's address.
  if (res.ok && !res.redirected) await cache.put(url, res);
}

// No skipWaiting here: a new worker waits until the person presses "reload", so an update never
// reloads the cashier in the middle of a sale. The first ever install activates on its own.
self.addEventListener("install", () => {});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("pharma-") && !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  const reply = () => event.ports[0] && event.ports[0].postMessage({ ok: true });
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "WARM") {
    event.waitUntil(
      caches.open(PAGE_CACHE)
        .then((c) => Promise.all(data.urls.filter((u) => OFFLINE_PAGE.test(new URL(u).pathname)).map((u) => keep(c, u).catch(() => {}))))
        .then(reply),
    );
  }
  // Sign-out and sign-in: drop stored screens only. The unsent operations live in IndexedDB
  // and are never touched from here.
  if (data.type === "CLEAR_PAGES") {
    event.waitUntil(
      caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k.endsWith("-pages")).map((k) => caches.delete(k))))
        .then(reply),
    );
  }
});

function offlinePage(pathname) {
  const ar = !pathname.startsWith("/en");
  const t = ar
    ? { title: "لا يوجد اتصال", body: "هذه الشاشة تحتاج إلى الإنترنت. الكاشير والورديات يعملان دون اتصال بعد فتحهما مرة واحدة.", pos: "فتح الكاشير", retry: "إعادة المحاولة" }
    : { title: "No connection", body: "This screen needs the internet. The cashier and shifts work offline once they have been opened.", pos: "Open the cashier", retry: "Try again" };
  const lang = ar ? "ar" : "en";
  return new Response(
    `<!doctype html><html lang="${lang}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title}</title>` +
    `<style>body{font-family:system-ui,sans-serif;background:#0f1b3d;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}a,button{display:inline-block;margin:6px;padding:12px 18px;border-radius:12px;border:0;font:inherit;background:#345aae;color:#fff;text-decoration:none}p{opacity:.8;max-width:32ch;margin-inline:auto;line-height:1.7}</style></head>` +
    `<body><main data-testid="offline-page"><h1>${t.title}</h1><p>${t.body}</p><a href="/${lang}/pos">${t.pos}</a><button onclick="location.reload()">${t.retry}</button></main></body></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/auth/")) return;

  // Build assets are content-hashed: serve from cache, fill on first sight.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate") {
    const storable = OFFLINE_PAGE.test(url.pathname);
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (storable && res.ok && !res.redirected) {
            const copy = res.clone();
            event.waitUntil(caches.open(PAGE_CACHE).then((c) => c.put(req, copy)));
          }
          return res;
        })
        .catch(async () => {
          if (storable) {
            const c = await caches.open(PAGE_CACHE);
            const hit = (await c.match(req)) || (await c.match(req, { ignoreSearch: true }));
            if (hit) return hit;
          }
          return offlinePage(url.pathname);
        }),
    );
    return;
  }

  // The app keeps its own catalogue in IndexedDB; API failures surface as errors.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(req).catch(() => new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } })));
  }
});
