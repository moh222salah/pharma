import { chromium } from "playwright";
import fs from "node:fs";
import pg from "pg";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url", "utf8").trim() });
await db.connect();
const before = (await db.query("select count(*)::int c from sales")).rows[0].c;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
const out = {};
await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(3500);
const outbox = () => p.evaluate(() => new Promise((res) => { const r = indexedDB.open("pharma-offline"); r.onsuccess = () => { const db = r.result; const tx = db.transaction("outbox", "readonly"); const c = tx.objectStore("outbox").count(); c.onsuccess = () => res(c.result); c.onerror = () => res(-1); }; r.onerror = () => res(-1); }));
await ctx.setOffline(true);
await p.waitForTimeout(1200);
await p.click('[data-testid^="pos-product-"]');
await p.waitForTimeout(500);
await p.click('[data-testid="pos-open-cart"]');
await p.waitForTimeout(700);
const payBtn = await p.$('[data-testid="pos-pay-open-mobile"]');
if (payBtn) { await payBtn.click(); await p.waitForTimeout(900); }
await p.fill('[data-testid="pos-paid"]', '1000');
await p.waitForTimeout(300);
await p.click('[data-testid="pos-complete"]');
await p.waitForTimeout(1500);
out.offline = true;
out.outboxQueued = await outbox();
out.pillPending = await p.evaluate(() => document.querySelector(".conn-pending")?.textContent ?? null);
out.receiptOnScreen = await p.evaluate(() => document.body.innerText.match(/MOH-\d+/g)?.slice(0, 2) ?? null);
await p.screenshot({ path: "/downloads/shots/SYNC-390-queued.png" });
const t0 = Date.now();
await ctx.setOffline(false);
let ms = null, pendingAfter = null;
for (let i = 0; i < 600; i++) {
  const c = (await db.query("select count(*)::int c from sales")).rows[0].c;
  if (c > before) { ms = Date.now() - t0; break; }
  await p.waitForTimeout(100);
}
await p.waitForTimeout(400);
out.msToServerRow = ms;
out.outboxAfter = await outbox();
out.pillAfter = await p.evaluate(() => document.querySelector(".conn-pending")?.textContent ?? null);
out.receiptOnScreenAfter = await p.evaluate(() => document.body.innerText.match(/MOH-\d+/g)?.slice(0, 2) ?? null);
await p.screenshot({ path: "/downloads/shots/SYNC-390-synced.png" });
const row = (await db.query("select * from sales order by created_at desc limit 1")).rows[0];
out.row = { id: row.id, number: row.number ?? row.receipt_number ?? row.code ?? null, total: row.total, created_at: row.created_at, synced_at: row.synced_at ?? null, branch: row.branch_id, by: row.created_by ?? row.user_id ?? null };
console.log(JSON.stringify(out, null, 1));
await b.close(); await db.end();
