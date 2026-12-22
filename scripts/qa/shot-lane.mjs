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
  for (const screen of ["returns", "shifts", "purchases"]) {
    await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "load" });
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `${OUT}/${screen}-${tag}.png` });
    const stats = await page.locator(".stat").allInnerTexts();
    const pager = await page.locator('[data-testid="page-returns"], [data-testid="noresults-returns"]').allInnerTexts().catch(() => []);
    console.log(`${tag} ${screen} stats:`, JSON.stringify(stats.map((t) => t.replace(/\s+/g, " ").trim())));
    if (screen === "returns") {
      console.log(`${tag} returns pager/empty:`, JSON.stringify(pager), "suggest:", JSON.stringify((await page.locator("select option, li").allInnerTexts()).slice(0, 3).map(t=>t.replace(/\s+/g," ").trim())));
      console.log(`${tag} fold:`, JSON.stringify((await page.locator("details summary").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim())));
    }
    console.log(`${tag} ${screen} hscroll:`, await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
  }
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
