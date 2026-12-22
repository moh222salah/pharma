import { chromium, devices } from "playwright";
const BASE = "http://127.0.0.1:3100";
const PASS = process.env.P0_OWNER_PASS;
const b = await chromium.launch();
const seed = await b.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
const p0 = await seed.newPage();
await p0.goto(`${BASE}/ar/login`, { waitUntil: "domcontentloaded" });
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(PASS);
await p0.getByRole("button", { name: "تسجيل الدخول" }).click();
await p0.waitForURL(/\/ar\/(today|pos|shifts)/, { timeout: 30000 });
const state = await seed.storageState(); await seed.close();
for (const w of [1440, 1024, 768, 390]) {
  const phone = w < 768;
  const ctx = await b.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, storageState: state });
  await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
  const page = await ctx.newPage();
  await page.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const cut = [];
    cards.forEach((c) => {
      const t = c.querySelector("span.line-clamp-2");
      if (t && t.scrollHeight > t.clientHeight + 1) cut.push({ name: t.textContent.trim(), need: t.scrollHeight, have: t.clientHeight });
    });
    const heights = [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().height)))];
    const widths = [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().width)))];
    const longest = cards.map((c) => c.querySelector("span.line-clamp-2")?.textContent.trim() ?? "").sort((a, b) => b.length - a.length)[0];
    const firstRow = cards.filter((c) => Math.round(c.getBoundingClientRect().y) === Math.round(cards[0].getBoundingClientRect().y));
    const slot = (sel) => [...new Set(firstRow.map((c) => Math.round(c.querySelector(sel).getBoundingClientRect().bottom)))];
    return { n: cards.length, cols: firstRow.length, heights, widths, cut, longest,
      baselines: { icon: slot(".rounded-md"), title: slot("span.line-clamp-2"), count: slot('[data-testid^="pos-stock-"]'), price: slot("span.font-bold") },
      ovf: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  console.log(w, JSON.stringify(m));
  await page.screenshot({ path: `/downloads/shots/pos6-${w}.png` });
  if (w === 390) {
    await page.locator('[data-testid^="pos-product-"]').first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `/downloads/shots/pos-focus-390.png` });
  }
  await ctx.close();
}
await b.close();
