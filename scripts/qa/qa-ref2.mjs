import { chromium } from "playwright";
import fs from "node:fs";
const BASE = "http://localhost:3101";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const out = {};
await p.goto(`${BASE}/ar/login`, { waitUntil: "networkidle" });
await p.fill("#email", "owner@pharma.local");
await p.fill("#password", "QaPass12345");
await p.keyboard.press("Enter");
await p.waitForTimeout(2500);
await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(1800);

async function ringOne(offline) {
  await (await p.$$('[data-testid^="pos-product-"]'))[0].click();
  await p.waitForTimeout(250);
  await p.click('[data-testid="pos-cart-toggle"]');
  await p.waitForTimeout(500);
  await p.click('[data-testid="pos-pay-open"]');
  await p.waitForTimeout(500);
  const ref = (await p.textContent('[data-testid="pos-sale-ref"]')).trim();
  await p.click('[data-testid="pos-complete"]');
  await p.waitForTimeout(offline ? 1800 : 2500);
  return ref;
}

// 1 + 2: a sale, its preview, its printed output, its barcode
const ref1 = await ringOne(false);
out.ref1 = ref1;
await p.screenshot({ path: "/downloads/shots/QA-preview.png" });
const previewText = (await p.textContent('[data-testid="receipt"]')).replace(/\s+/g, " ");
out.previewHasRef = previewText.includes(ref1);
const barcodeSrc = await p.getAttribute('[data-testid="receipt"] img', "src");
out.barcodeSrc = barcodeSrc;
// the print output itself
const [popup] = await Promise.all([p.waitForEvent("popup"), p.click('[data-testid="receipt-print"]')]);
await popup.waitForLoadState("domcontentloaded").catch(() => {});
await popup.waitForTimeout(800);
const printed = await popup.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
out.printHasRef = printed.includes(ref1);
out.printedSample = printed.slice(0, 200);
await popup.pdf({ path: "/downloads/shots/QA-print.pdf", format: "A5", printBackground: true });
await popup.close();
await p.click('[data-testid="receipt-new"]').catch(() => {});
await p.waitForTimeout(500);
// 3: a sale rung with the network off, then synced
await ctx.setOffline(true);
const ref2 = await ringOne(true);
out.ref2Offline = ref2;
await p.screenshot({ path: "/downloads/shots/QA-offline-receipt.png" });
await ctx.setOffline(false);
await p.waitForTimeout(4000);
const clientId = await p.evaluate(async () => {
  const req = indexedDB.open("pharma-offline");
  const d = await new Promise((res) => { req.onsuccess = () => res(req.result); });
  const tx = d.transaction("outbox", "readonly");
  const all = await new Promise((res) => { const r = tx.objectStore("outbox").getAll(); r.onsuccess = () => res(r.result); });
  const row = all.find((s) => s.receipt_no === undefined ? false : true);
  return all.map((s) => ({ client_id: s.client_id, receipt_no: s.receipt_no, status: s.status }));
});
out.outbox = clientId;
// 4: search the number
const sr = await p.evaluate(async (q) => (await fetch(`/api/search?q=${encodeURIComponent(q)}`)).json(), ref1);
out.searchHit = JSON.stringify(sr).includes(ref1);
out.searchSample = JSON.stringify(sr).slice(0, 300);
await p.goto(`${BASE}/ar/sales`, { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
out.salesListHasRef = (await p.content()).includes(ref1);
await p.screenshot({ path: "/downloads/shots/QA-sales.png" });
fs.writeFileSync("/tmp/qa-ref2.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
