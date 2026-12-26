import { chromium } from 'playwright';
const FAKE = `
self.addEventListener('install', (e) => { e.waitUntil(caches.open('pharma-v1-pages').then(c => c.put('/fake-marker', new Response('old')))); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', () => {});
`;
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 } });
let servedFake = false;
await c.route('**/sw.js', async (route) => {
  if (!servedFake) { servedFake = true; await route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE }); }
  else await route.continue();
});
const p = await c.newPage();
let navs = 0;
p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
await p.goto('http://localhost:3100/ar/login', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(2500);
const before = await p.evaluate(async () => ({ controlled: !!navigator.serviceWorker.controller, keys: await caches.keys() }));
// a tab coming back to the foreground is what a phone does between visits
await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await p.waitForTimeout(6000);
const after = await p.evaluate(async () => ({ keys: await caches.keys(), ctrl: !!navigator.serviceWorker.controller }));
console.log(JSON.stringify({ before, after, navs, servedFake }));
await b.close();
