import { chromium } from "playwright";
import fs from "node:fs";
import { PNG } from "/tmp/pgembed/node_modules/pngjs/lib/png.js";
import pkg from "/tmp/pgembed/node_modules/@zxing/library/cjs/index.js";
const { MultiFormatReader, BarcodeFormat, DecodeHintType, RGBLuminanceSource, BinaryBitmap, HybridBinarizer } = pkg;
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

async function ring() {
  await (await p.$$('[data-testid^="pos-product-"]'))[0].click();
  await p.waitForTimeout(250);
  await p.click('[data-testid="pos-cart-toggle"]');
  await p.waitForTimeout(500);
  await p.click('[data-testid="pos-pay-open"]');
  await p.waitForTimeout(500);
  const ref = (await p.textContent('[data-testid="pos-sale-ref"]')).trim();
  await p.click('[data-testid="pos-complete"]');
  await p.waitForTimeout(2600);
  return ref;
}
const ref1 = await ring();
out.ref1 = ref1;
await p.screenshot({ path: "/downloads/shots/QA-preview.png" });
const row = await p.evaluate(async () => (await (await fetch("/api/sales?limit=1")).json()).sales[0]);
out.serverRow1 = { id: row.id, receipt_no: row.receipt_no };
// the printed output: the receipt document itself, printed to PDF
await p.goto(`${BASE}/ar/receipt/${row.id}`, { waitUntil: "networkidle" });
await p.emulateMedia({ media: "print" });
await p.pdf({ path: "/downloads/shots/QA-print.pdf", format: "A5", printBackground: true, margin: { top: "4mm", bottom: "4mm", left: "4mm", right: "4mm" } });
await p.screenshot({ path: "/downloads/shots/QA-print-page.png", fullPage: true });
await p.emulateMedia({ media: "screen" });
// the barcode, decoded
const img = await p.$eval("img[src*='/api/receipt/barcode']", (el) => el.getAttribute("src")).catch(() => null);
out.barcodeSrc = img;
if (img) {
  const buf = Buffer.from(await (await fetch(BASE + img)).arrayBuffer());
  const png = PNG.sync.read(buf);
  const argb = new Int32Array(png.width * png.height);
  for (let i = 0; i < argb.length; i++) {
    const o = i * 4;
    argb[i] = (255 << 24) | (png.data[o] << 16) | (png.data[o + 1] << 8) | png.data[o + 2];
  }
  const hints = new Map(); hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]);
  try {
    const res = new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, png.width, png.height))), hints);
    out.barcodeDecoded = res.getText();
  } catch (e) { out.barcodeDecoded = "decode failed: " + e.message; }
}
// a sale rung with the network off, then synced
await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
await ctx.setOffline(true);
const ref2 = await ring();
out.ref2 = ref2;
out.receiptVisibleOffline = await p.isVisible('[data-testid="receipt"]');
await p.screenshot({ path: "/downloads/shots/QA-offline.png" });
await ctx.setOffline(false);
await p.waitForTimeout(5000);
const rows = await p.evaluate(async () => (await (await fetch("/api/sales?limit=5")).json()).sales.map((s) => ({ receipt_no: s.receipt_no, offline: s.created_offline })));
out.serverRows = rows;
// search the printed number
const sr = await p.evaluate(async (q) => await (await fetch(`/api/search?q=${encodeURIComponent(q)}`)).json(), ref1);
out.searchHit = JSON.stringify(sr).includes(ref1);
out.searchRow = JSON.stringify(sr).slice(0, 400);
await p.goto(`${BASE}/ar/sales`, { waitUntil: "networkidle" });
await p.waitForTimeout(1200);
out.salesListHasRef = (await p.content()).includes(ref1);
await p.screenshot({ path: "/downloads/shots/QA-sales.png" });
fs.writeFileSync("/tmp/qa-ref3.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
