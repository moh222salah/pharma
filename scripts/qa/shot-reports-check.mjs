import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();
const errors = [];
for (const [w, h, tag, dsf] of [[390, 844, "390", 2], [1440, 900, "1440", 1]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${tag}: ${e}`));
  await page.goto(BASE + "/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);
  for (const screen of ["stock", "reports"]) {
    await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "load" });
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/cards-${screen}-${tag}.png` });
  }
  const pay = await page.locator('[data-testid="payments-total"]').innerText();
  const rec = await page.locator('[data-testid="payments-reconcile"]').innerText();
  const bars = await page.locator("section:has([data-testid=payments-total]) li").allInnerTexts();
  const tops = await page.locator("section:has-text('الأكثر مبيعاً') li").allInnerTexts();
  console.log(`${tag} payments total:`, pay.replace(/\s+/g, " "), "| reconcile:", rec.replace(/\s+/g, " "));
  console.log(`${tag} methods:`, JSON.stringify(bars.map((t) => t.replace(/\s+/g, " ").trim())));
  console.log(`${tag} top:`, JSON.stringify(tops.slice(0, 3).map((t) => t.replace(/\s+/g, " ").trim())));
  console.log(`${tag} hscroll:`, await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
