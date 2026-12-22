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
  await page.waitForTimeout(1200);
  const allTab = page.getByTestId("pos-tab-all");
  if (await allTab.count()) { await allTab.click().catch(() => {}); }
  await page.waitForTimeout(600);
  if (!(await page.locator('[data-testid^="pos-product-"]').count())) {
    console.log(w, "NO CARDS", (await page.locator("body").innerText()).slice(0, 300).replace(/\n/g, " | "));
    await page.screenshot({ path: `/downloads/shots/pos6-${w}.png` });
    await ctx.close(); continue;
  }
  const m = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const rects = cards.map((c) => { const r = c.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), name: (c.querySelector("span.line-clamp-2")?.textContent ?? "").trim() }; });
    // group by row
    const rows = {};
    for (const r of rects) { (rows[r.y] ||= []).push(r); }
    const rowList = Object.keys(rows).map(Number).sort((a, b) => a - b).map((y) => ({ y, n: rows[y].length, h: [...new Set(rows[y].map((r) => r.h))], w: [...new Set(rows[y].map((r) => r.w))] }));
    // gaps
    const r0 = rows[rowList[0].y].slice().sort((a, b) => a.x - b.x);
    const hGaps = r0.slice(1).map((r, i) => Math.round(r.x - (r0[i].x + r0[i].w)));
    const vGaps = rowList.slice(1).map((row, i) => Math.round(row.y - (rowList[i].y + rowList[i].h[0])));
    // baselines inside the first three cards of the first row
    const base = (el) => el ? Math.round(el.getBoundingClientRect().bottom) : null;
    const firstRow = cards.filter((c) => Math.round(c.getBoundingClientRect().y) === rowList[0].y);
    const slots = firstRow.map((c) => ({
      iconTop: base(c.querySelector(".rounded-lg")),
      titleBottom: base(c.querySelector("span.line-clamp-2")),
      countBottom: base(c.querySelector('[data-testid^="pos-stock-"]')),
      priceBottom: base(c.querySelector("span.tabular-nums.font-bold")),
    }));
    return {
      total: cards.length, cols: rowList[0].n, rows: rowList.map((r) => r.n),
      heights: [...new Set(rects.map((r) => r.h))], widths: [...new Set(rects.map((r) => r.w))],
      hGaps: [...new Set(hGaps)], vGaps: [...new Set(vGaps)],
      lastRow: rowList[rowList.length - 1].n, gridRight: Math.round(document.querySelector('[data-testid^="pos-product-"]').parentElement.getBoundingClientRect().width),
      slotsAligned: { icon: new Set(slots.map((s) => s.iconTop)).size, title: new Set(slots.map((s) => s.titleBottom)).size, count: new Set(slots.map((s) => s.countBottom)).size, price: new Set(slots.map((s) => s.priceBottom)).size },
      sample: slots.slice(0, 2),
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  console.log(w, JSON.stringify(m), "errors:", errs.length);
  await page.screenshot({ path: `/downloads/shots/pos6-${w}.png` });
  await ctx.close();
}
await browser.close();
