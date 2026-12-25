import { chromium } from "playwright";
import fs from "node:fs";
const BASE = "http://localhost:3101";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const out = {};
await p.goto(`${BASE}/ar/login`, { waitUntil: "networkidle" });
await p.fill('input[type="email"], input[name="email"]', "owner@pharma.local");
await p.fill('input[type="password"]', "QaPass12345");
await p.keyboard.press("Enter");
await p.waitForTimeout(2500);
out.afterLogin = p.url();
await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(2000);
out.posLoaded = await p.isVisible('[data-pos-hero]').catch(() => false);
out.cards = (await p.$$('[data-testid^="pos-product-"]')).length;
// first sale, online, cash
await (await p.$$('[data-testid^="pos-product-"]'))[0].click(); await p.waitForTimeout(300);
await p.click('[data-testid="pos-cart-toggle"]'); await p.waitForTimeout(600);
await p.click('[data-testid="pos-pay-open"]'); await p.waitForTimeout(600);
out.ref1 = (await p.textContent('[data-testid="pos-sale-ref"]'))?.trim();
// the shift gate lives inside the payment step
if (await p.isVisible('[data-testid="pos-open-shift-inline"]')) {
  await p.fill('[data-testid="pos-opening-cash-inline"]', "200");
  await p.click('[data-testid="pos-open-shift-inline"]');
  await p.waitForTimeout(1500);
  out.shiftOpened = true;
}
await p.click('[data-testid="pos-complete"]');
await p.waitForTimeout(2500);
out.receiptVisible = await p.isVisible('[data-testid="receipt"]').catch(() => false);
out.receiptText = out.receiptVisible ? (await p.textContent('[data-testid="receipt"]')).replace(/\s+/g, " ").slice(0, 240) : null;
await p.screenshot({ path: "/downloads/shots/QA-1-preview.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
