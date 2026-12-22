import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();

async function signIn(page) {
  await page.goto(BASE + "/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);
}

const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await signIn(page);
await page.goto(BASE + "/ar/pos", { waitUntil: "load" });
await page.waitForTimeout(1200);
const search = page.getByTestId("pos-search");
await search.fill("بيتادين");
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/names-shelf-390.png` });
await page.getByTestId("pos-product-BTD120").click();
await page.waitForTimeout(200);
await search.fill("سرنجات");
await page.waitForTimeout(400);
await page.getByTestId("pos-product-SRG5").click();
await page.waitForTimeout(300);
await page.getByTestId("pos-open-cart").click();
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/names-cart-390.png` });
console.log("cart lines:", JSON.stringify(await page.locator(".cart-line").allInnerTexts()));
console.log("mobile hscroll:", await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));

const wide = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const wp = await wide.newPage();
await signIn(wp);
await wp.goto(BASE + "/ar/pos", { waitUntil: "load" });
await wp.waitForTimeout(1200);
await wp.screenshot({ path: `${OUT}/names-till-1440.png` });
const tiles = await wp.locator('[data-testid^="pos-product-"]').allInnerTexts();
console.log("desktop tiles:", JSON.stringify(tiles.map((t) => t.replace(/\s+/g, " ").trim())));
console.log("desktop hscroll:", await wp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1));
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
