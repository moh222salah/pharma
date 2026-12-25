import { chromium } from "playwright";
import fs from "node:fs";
import pg from "pg";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url", "utf8").trim() });
await db.connect();
const cols = (await db.query("select column_name from information_schema.columns where table_name='sales'")).rows.map(r => r.column_name);
const receiptCol = cols.find(c => /receipt|number|code/.test(c)) ?? "id";
const before = (await db.query("select count(*)::int c from sales")).rows[0].c;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
const out = { receiptCol };
await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(4000);
const outbox = () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open("pharma-offline"); r.onsuccess = () => { const tx = r.result.transaction("outbox", "readonly"); const c = tx.objectStore("outbox").count(); c.onsuccess = () => res(c.result); c.onerror = () => res(-1); }; r.onerror = () => res(-1); }));
out.outboxAtStart = await outbox();
// the header, empty cart, light
await p.screenshot({ path: "/downloads/shots/N1-390-pos-empty.png" });
out.header = await p.evaluate(() => { const h = document.querySelectorAll("header.app-header")[1] ?? document.querySelector("header.app-header"); const r = h?.getBoundingClientRect(); const s = h?.querySelector("input")?.getBoundingClientRect(); return { headerW: r && Math.round(r.width), searchW: s && Math.round(s.width), pct: s && r ? Math.round((s.width / r.width) * 100) : null, buttons: [...(h?.querySelectorAll("a,button") ?? [])].map(x => x.getAttribute("data-testid") ?? x.getAttribute("aria-label")).filter(Boolean) }; });
out.float = await p.evaluate(() => { const f = document.querySelector('[data-testid="pos-float-cart"]'); const r = f?.getBoundingClientRect(); const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')].map(c => c.getBoundingClientRect()); const overlap = r ? cards.some(c => !(c.right < r.left || c.left > r.right || c.bottom < r.top || c.top > r.bottom)) : null; const dock = document.querySelector(".dock")?.getBoundingClientRect(); return { text: f?.innerText.replace(/\n+/g, " | "), rect: r && { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, overlapsCard: overlap, dockTop: dock && Math.round(dock.top), barGone: !document.querySelector('[data-testid="pos-mobile-bar"]') }; });
// shift, if the till has none open
const shiftClosed = await p.$('[data-testid="pos-shift-closed"] button');
if (shiftClosed) { await shiftClosed.click(); await p.waitForTimeout(1800); }
out.shift = await p.evaluate(() => Boolean(document.querySelector('[data-testid="pos-shift-open"]')) || !document.querySelector('[data-testid="pos-shift-closed"]'));
// the network goes down
await ctx.setOffline(true);
await p.waitForTimeout(1000);
await p.click('[data-testid^="pos-product-"]');
await p.waitForTimeout(400);
await p.click('[data-testid="pos-float-cart"]');
await p.waitForTimeout(700);
const pay = await p.$('[data-testid="pos-pay-open-mobile"]');
if (pay) { await pay.click(); await p.waitForTimeout(800); }
await p.fill('[data-testid="pos-paid"]', "1000");
await p.waitForTimeout(200);
await p.click('[data-testid="pos-complete"]');
await p.waitForTimeout(1600);
out.outboxQueued = await outbox();
out.toast = await p.evaluate(() => document.body.innerText.match(/حُفظت|محفوظ|بدون اتصال|هتتزامن|المزامنة/g)?.slice(0, 3) ?? null);
await p.screenshot({ path: "/downloads/shots/N2-390-queued.png" });
const t0 = Date.now();
await ctx.setOffline(false);
let ms = null;
for (let i = 0; i < 400; i++) {
  const c = (await db.query("select count(*)::int c from sales")).rows[0].c;
  if (c > before) { ms = Date.now() - t0; break; }
  await p.waitForTimeout(100);
}
out.msToServerRow = ms;
await p.waitForTimeout(600);
out.outboxAfter = await outbox();
out.floatAfter = await p.evaluate(() => document.querySelector('[data-testid="pos-float-cart"]')?.innerText.replace(/\n+/g, " | "));
await p.screenshot({ path: "/downloads/shots/N3-390-synced.png" });
const row = (await db.query(`select ${receiptCol} as receipt, total, created_at, synced_at, status from sales order by created_at desc limit 1`)).rows[0];
out.row = row;
console.log(JSON.stringify(out, null, 1));
await b.close(); await db.end();
