import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "no-preference" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);

const shots = [
  ["motion-today-390", "/ar/today", true],
  ["motion-pos-390", "/ar/pos", false],
  ["motion-stock-390", "/ar/stock", false],
  ["motion-sales-390", "/ar/sales", false],
  ["motion-shifts-390", "/ar/shifts", false],
  ["motion-reports-390", "/ar/reports", false],
];
for (const [name, path, full] of shots) {
  await page.goto(BASE + path, { waitUntil: "load" });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  const hscroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  console.log(name, "hscroll:", hscroll);
}
// the drawer, open, over today
await page.goto(BASE + "/ar/today", { waitUntil: "load" });
await page.waitForTimeout(900);
await page.getByRole("button", { name: "menu" }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/motion-drawer-390.png` });
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
