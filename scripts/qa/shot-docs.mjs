import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const OUT = "docs/screens";
const b = await chromium.launch();

async function grab({ locale, width, height, path, name, full = false, cart = false, shift = false }) {
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: locale === "ar" ? "ar-EG" : "en-GB" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/${locale}/login`);
  await page.getByLabel(locale === "ar" ? "البريد الإلكتروني" : "Email").fill("p0.owner@pharma.local");
  await page.getByLabel(locale === "ar" ? "كلمة المرور" : "Password").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: locale === "ar" ? "تسجيل الدخول" : "Sign in" }).click();
  await page.waitForURL(new RegExp(`/${locale}/today`));
  if (shift) {
    const boot = await (await page.request.get(`${BASE}/api/bootstrap`)).json();
    if (!boot.shift?.id) await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: boot.branch_id, opening_cash: 500 } });
  }
  await page.goto(`${BASE}/${locale}/${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1400);
  if (cart) {
    await page.getByTestId("pos-tab-all").click();
    await page.waitForTimeout(300);
    const cards = page.locator('[data-testid^="pos-product-"]');
    const ids = (await cards.evaluateAll((els) => Array.from(new Set(els.map((e) => e.getAttribute("data-testid")))))).filter((x) => !x.includes("pos-stock")).slice(0, 3);
    for (const id of ids) await page.getByTestId(id).click();
    await page.waitForTimeout(300);
    if (width < 500) { await page.getByTestId("pos-open-cart").click(); await page.waitForTimeout(700); }
  }
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  console.log("shot", name);
  await ctx.close();
}

await grab({ locale: "ar", width: 1440, height: 900, path: "today", name: "today-ar-1440" });
await grab({ locale: "ar", width: 390, height: 844, path: "today", name: "today-ar-390", full: true });
await grab({ locale: "en", width: 1440, height: 900, path: "pos", name: "pos-en-1440", cart: true, shift: true });
await grab({ locale: "ar", width: 390, height: 844, path: "pos", name: "pos-ar-390", cart: true, shift: true });
await grab({ locale: "ar", width: 390, height: 844, path: "stock", name: "stock-ar-390" });
await grab({ locale: "en", width: 1440, height: 900, path: "reports", name: "reports-en-1440", full: true });
await b.close();
