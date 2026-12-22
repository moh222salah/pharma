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
  await page.goto(`${BASE}/ar/customers`, { waitUntil: "load" });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${OUT}/customers-${tag}.png` });
  console.log(`${tag} customers stats:`, JSON.stringify((await page.locator(".stat").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim())));
  console.log(`${tag} noresults:`, JSON.stringify(await page.locator('[data-testid="noresults-customers"]').allInnerTexts()));
  console.log(`${tag} customers rows:`, await page.locator('[data-table="customers"] tbody tr[data-row]').count(), "cards:", await page.locator('[data-list="customers"] [data-row]').count());
  await page.goto(`${BASE}/ar/purchases`, { waitUntil: "load" });
  await page.waitForTimeout(1200);
  if (tag === "390") {
    const list = page.locator('[data-list="purchases"]');
    await list.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await list.screenshot({ path: `${OUT}/purchases-rows-390.png` });
    await page.screenshot({ path: `${OUT}/purchases-390.png` });
  } else {
    const table = page.locator('section.card table').last();
    await table.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await table.screenshot({ path: `${OUT}/purchases-rows-1440.png` });
    await page.screenshot({ path: `${OUT}/purchases-1440.png` });
  }
  console.log(`${tag} demo badges on purchases:`, await page.locator("text=تجريبي").count());
  await ctx.close();
}
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
