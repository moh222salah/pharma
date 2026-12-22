import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const screens = (process.env.SCREENS || "products,customers,purchases").split(",");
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
  for (const screen of screens) {
    await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "load" });
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/${screen}-${tag}.png` });
    const stats = await page.locator(".stat").allInnerTexts();
    const rows = await page.locator('[data-row]').count();
    const demo = await page.locator("text=تجريبي").count();
    console.log(`${tag} ${screen} stats:`, JSON.stringify(stats.map((t) => t.replace(/\s+/g, " ").trim())), "rows:", rows, "demo badges:", demo);
    console.log(`${tag} ${screen} hscroll:`, await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  }
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
