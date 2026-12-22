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
  for (const screen of ["sales", "returns"]) {
    await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "load" });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${screen}-${tag}.png` });
  }
  const stats = await page.locator(".stat").allInnerTexts();
  const rows = await page.locator("tbody tr").count();
  const cashiers = await page.evaluate(() => [...document.querySelectorAll("tbody tr td:nth-child(4)")].slice(0, 4).map((e) => e.textContent.trim()));
  console.log(`${tag} returns stats:`, JSON.stringify(stats.map((t) => t.replace(/\s+/g, " ").trim())), "rows:", rows, "cashiers:", JSON.stringify(cashiers));
  await page.goto(`${BASE}/ar/sales`, { waitUntil: "load" });
  await page.waitForTimeout(900);
  const s2 = await page.locator(".stat").allInnerTexts();
  const foot = await page.locator('[data-testid="sales-listed-total"]').innerText();
  console.log(`${tag} sales stats:`, JSON.stringify(s2.map((t) => t.replace(/\s+/g, " ").trim())));
  console.log(`${tag} sales footer:`, foot.replace(/\s+/g, " "), "hscroll:", await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
