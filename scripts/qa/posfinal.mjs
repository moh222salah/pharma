import { chromium, devices } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const PASS = process.env.P0_OWNER_PASS;
const browser = await chromium.launch();
const seed = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
const p0 = await seed.newPage();
await p0.goto(`${BASE}/ar/login`, { waitUntil: "domcontentloaded" });
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(PASS);
await p0.getByRole("button", { name: "تسجيل الدخول" }).click();
await p0.waitForURL(/\/ar\/(today|pos|shifts)/, { timeout: 30000 });
const state = await seed.storageState();
await seed.close();

for (const w of [1440, 1024, 768, 390]) {
  const isPhone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: isPhone ? 844 : 900 }, isMobile: isPhone, hasTouch: isPhone, deviceScaleFactor: isPhone ? 2 : 1, storageState: state });
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(500);
  const grid = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const rows = {};
    cards.forEach((c) => { const r = c.getBoundingClientRect(); (rows[Math.round(r.y)] ||= []).push(Math.round(r.width)); });
    const ys = Object.keys(rows).map(Number).sort((a, b) => a - b);
    return { total: cards.length, cols: rows[ys[0]].length, perRow: ys.map((y) => rows[y].length), widths: [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().width)))], heights: [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().height)))] };
  });
  await page.screenshot({ path: `/downloads/shots/pos6-${w}.png` });
  let sel = null;
  if (w === 390) {
    const card = page.locator('[data-testid^="pos-product-"]').first();
    await card.click();
    await page.waitForTimeout(600);
    sel = await page.evaluate(() => ({
      active: document.activeElement?.getAttribute?.("data-testid") ?? document.activeElement?.tagName,
      anyInputFocused: document.activeElement?.tagName === "INPUT",
      searchValue: document.querySelector('[data-testid="pos-search"]').value,
      cartCount: document.querySelector('[data-testid="pos-bar-count"]')?.textContent,
    }));
    await page.screenshot({ path: `/downloads/shots/pos-focus-390.png` });
  }
  console.log(w, JSON.stringify(grid), sel ? "select:" + JSON.stringify(sel) : "", "errors:" + errs.length);
  await ctx.close();
}
await browser.close();
