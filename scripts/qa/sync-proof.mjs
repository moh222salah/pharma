import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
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
await p.waitForTimeout(4500);
// the shop loses its connection
await ctx.setOffline(true);
await p.waitForTimeout(1200);
out.offlineLabel = await p.evaluate(() => document.body.innerText.match(/غير متصل|بانتظار المزامنة[^\n]*/g)?.slice(0, 3));
await p.click('[data-testid^="pos-product-"]');
await p.waitForTimeout(500);
await p.click('[data-testid="pos-open-cart"]');
await p.waitForTimeout(700);
const payBtn = await p.$('[data-testid="pos-pay-open-mobile"]');
if (payBtn) { await payBtn.click(); await p.waitForTimeout(900); }
await p.screenshot({ path: "/downloads/shots/SYNC-390-offline-sheet.png" });
await p.click('[data-testid="pos-complete"]');
await p.waitForTimeout(1500);
out.queuedBadge = await p.evaluate(() => document.body.innerText.match(/بانتظار المزامنة[^\n]*/g)?.slice(0, 3));
out.receiptOffline = await p.evaluate(() => document.body.innerText.match(/MOH-\d+/g)?.slice(0, 2));
await p.screenshot({ path: "/downloads/shots/SYNC-390-queued.png" });
// the connection comes back: the clock starts here
const t0 = Date.now();
await ctx.setOffline(false);
let ms = null;
for (let i = 0; i < 300; i++) {
  const pending = await p.evaluate(() => document.body.innerText.match(/بانتظار المزامنة\s*·?\s*(\d+)/)?.[1] ?? null);
  if (pending === null) { ms = Date.now() - t0; break; }
  await p.waitForTimeout(100);
}
out.msToClear = ms;
out.afterBadge = await p.evaluate(() => document.body.innerText.match(/تمت مزامنة[^\n]*|بانتظار المزامنة[^\n]*/g)?.slice(0, 3));
await p.screenshot({ path: "/downloads/shots/SYNC-390-synced.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
