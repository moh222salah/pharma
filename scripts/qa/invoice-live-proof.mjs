import { chromium } from "playwright";
const base = process.env.BASE ?? "https://pharma-phi-three.vercel.app";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const out = { base };
await p.goto(`${base}/ar/login`, { waitUntil: "load" });
await p.fill("#email", "cashier1@pharma.com");
await p.fill("#password", "cashier1@pharma.com");
await p.getByRole("button", { name: /تسجيل الدخول/ }).click();
await p.waitForURL(/\/today|\/pos/, { timeout: 25000 });
await p.goto(`${base}/ar/pos`, { waitUntil: "load" });
await p.waitForSelector(".pos-card", { timeout: 25000 });
await p.waitForTimeout(1200);
// one item on the cart
await p.locator('[data-testid^="pos-product-"]').first().click();
await p.waitForTimeout(600);
if (await p.locator('[data-testid="pos-cart-toggle"]').isVisible().catch(() => false)) {
  await p.locator('[data-testid="pos-cart-toggle"]').click();
} else if (await p.locator('[data-testid="pos-mobile-bar"]').count()) {
  await p.locator('[data-testid="pos-mobile-bar"] button').last().click();
}
await p.waitForTimeout(900);
await p.locator('[data-testid="pos-pay-open"]').click();
await p.waitForSelector('[data-testid="pos-pay-sheet"]', { timeout: 20000 });
await p.waitForTimeout(1200);
out.sheetRef = (await p.locator('[data-testid="pos-sale-ref"]').innerText()).trim();
await p.screenshot({ path: "/downloads/shots/INV-1-sheet.png" });
// a shift is needed; the sheet opens one in place
if (await p.locator('[data-testid="pos-shift-inline"]').count()) {
  await p.locator('[data-testid="pos-opening-cash-inline"]').fill("0");
  await p.locator('[data-testid="pos-open-shift-inline"]').click();
  await p.waitForTimeout(2500);
  out.shiftOpenedInline = true;
}
await p.locator('[data-testid="pos-pay-cash"]').click().catch(() => {});
await p.waitForTimeout(400);
await p.getByRole("button", { name: /تأكيد الدفع/ }).click();
await p.waitForTimeout(4000);
out.receiptRef = await p.locator("text=/PH-[A-Z0-9]+-\\d{8}-\\d{3,}/").first().innerText().catch(() => null);
await p.screenshot({ path: "/downloads/shots/INV-2-receipt.png" });
// the sales list
await p.goto(`${base}/ar/sales`, { waitUntil: "load" });
await p.waitForSelector("text=/PH-[A-Z0-9]+-\\d{8}-\\d{3,}/", { timeout: 25000 });
out.listRef = (await p.locator("text=/PH-[A-Z0-9]+-\\d{8}-\\d{3,}/").first().innerText()).trim();
await p.screenshot({ path: "/downloads/shots/INV-3-list.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
