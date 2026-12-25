import { chromium } from "playwright";
import fs from "node:fs";
import { PNG } from "/tmp/pgembed/node_modules/pngjs/lib/png.js";
import pkg from "/tmp/pgembed/node_modules/@zxing/library/cjs/index.js";
const { MultiFormatReader, BarcodeFormat, DecodeHintType, RGBLuminanceSource, BinaryBitmap, HybridBinarizer } = pkg;
const BASE = "http://localhost:3101";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await ctx.addInitScript(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("pharma-ref-counter:")) localStorage.removeItem(k); const d = new Date(); const p2 = (n) => String(n).padStart(2, "0"); const day = `${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}`; localStorage.setItem(`pharma-ref-counter:01:${day}`, "2"); });
const out = {};
await p.goto(`${BASE}/ar/login`, { waitUntil: "networkidle" });
await p.fill("#email", "owner@pharma.local");
await p.fill("#password", "QaPass12345");
await p.keyboard.press("Enter");
await p.waitForTimeout(2500);
await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(1600);
await (await p.$$('[data-testid^="pos-product-"]'))[0].click(); await p.waitForTimeout(250);
await p.click('[data-testid="pos-cart-toggle"]'); await p.waitForTimeout(500);
await p.click('[data-testid="pos-pay-open"]'); await p.waitForTimeout(500);
const ref = (await p.textContent('[data-testid="pos-sale-ref"]')).trim();
out.ref = ref;
await p.click('[data-testid="pos-complete"]'); await p.waitForTimeout(2800);
out.previewHas = (await p.textContent('[data-testid="receipt"]')).includes(ref);
await p.screenshot({ path: "/downloads/shots/QA-preview.png" });
const row = await p.evaluate(async () => (await (await fetch("/api/sales?limit=1")).json()).sales[0]);
out.row = { id: row.id, receipt_no: row.receipt_no };
// printed output
await p.goto(`${BASE}/ar/receipt/${row.id}`, { waitUntil: "networkidle" });
await p.screenshot({ path: "/downloads/shots/QA-print-page.png", fullPage: true });
await p.emulateMedia({ media: "print" });
await p.pdf({ path: "/downloads/shots/QA-print.pdf", format: "A6", printBackground: true, margin: { top: "3mm", bottom: "3mm", left: "3mm", right: "3mm" } });
await p.emulateMedia({ media: "screen" });
// the barcode
const src = await p.$eval("img[src*='/api/receipt/barcode']", (el) => el.getAttribute("src")).catch(() => null);
out.barcodeSrc = src;
if (src) {
  const buf = Buffer.from(await (await fetch(BASE + src)).arrayBuffer());
  const png = PNG.sync.read(buf);
  const argb = new Int32Array(png.width * png.height);
  for (let i = 0; i < argb.length; i++) { const o = i * 4; argb[i] = (255 << 24) | (png.data[o] << 16) | (png.data[o + 1] << 8) | png.data[o + 2]; }
  const hints = new Map(); hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]);
  try { out.barcodeDecoded = new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(argb, png.width, png.height))), hints).getText(); }
  catch (e) { out.barcodeDecoded = "decode failed: " + e.message; }
}
// search, through the box the cashier uses
await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
const box = await p.$('[data-testid="global-search"]');
await box.click();
await box.type(ref, { delay: 12 });
await p.waitForTimeout(1500);
out.searchVisible = (await p.content()).includes(ref);
await p.screenshot({ path: "/downloads/shots/QA-search.png" });
const api = await p.evaluate(async (u) => { const r = await fetch(u); return { status: r.status, body: (await r.text()).slice(0, 400) }; }, `/api/search?q=${ref}`);
out.searchApi = api;
fs.writeFileSync("/tmp/qa-ref4.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
