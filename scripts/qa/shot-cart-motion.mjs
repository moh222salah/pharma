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
await page.goto(BASE + "/ar/pos", { waitUntil: "load" });
await page.waitForTimeout(1200);

const tiles = page.locator('[data-testid^="pos-product-"]');
await tiles.nth(0).click(); await page.waitForTimeout(180);
await tiles.nth(1).click(); await page.waitForTimeout(180);
await page.screenshot({ path: `${OUT}/cart-1-shelf-390.png` });
console.log("bar:", (await page.getByTestId("pos-bar-total").innerText()).trim(), "|", (await page.getByTestId("pos-bar-count").innerText()).trim());

// mid-rise: the sheet is caught while it is still coming up
const tap = page.getByTestId("pos-open-cart");
await tap.click();
await page.waitForTimeout(70);
await page.screenshot({ path: `${OUT}/cart-2-rising-390.png`, animations: "allow" });
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/cart-3-open-390.png` });

const state = await page.evaluate(() => ({
  backdrop: !!document.querySelector(".cart-backdrop"),
  bodyOverflow: getComputedStyle(document.body).overflow,
  hscroll: document.documentElement.scrollWidth > window.innerWidth + 1,
  lines: document.querySelectorAll(".cart-line").length,
  handle: !!document.querySelector(".cart-sheet .rounded-full.bg-ink\\/15"),
  sheetAnim: getComputedStyle(document.querySelector(".cart-sheet")).animationName,
  lineAnim: document.querySelector(".cart-line") ? getComputedStyle(document.querySelector(".cart-line")).animationName : null,
}));
console.log(JSON.stringify(state));

// the quantity answers a tap
const plus = page.locator('button[aria-label="plus"]').first();
await plus.click();
await page.waitForTimeout(60);
await page.screenshot({ path: `${OUT}/cart-4-qty-390.png`, animations: "allow" });
await page.waitForTimeout(400);
console.log("qty:", await page.locator('[data-testid^="pos-qty-"]').first().innerText(), "total:", (await page.getByTestId("pos-total").innerText()).trim());

// escape puts the sheet back down
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
console.log("after esc:", JSON.stringify(await page.evaluate(() => ({
  sheet: !!document.querySelector(".cart-sheet"),
  backdrop: !!document.querySelector(".cart-backdrop"),
  bodyOverflow: getComputedStyle(document.body).overflow || "(empty)",
}))));
await page.screenshot({ path: `${OUT}/cart-5-closed-390.png` });
console.log("console errors:", errors.length, errors.slice(0, 3));

// The desktop column: same cart, no sheet, no backdrop.
const wide = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const wp = await wide.newPage();
await wp.goto(BASE + "/ar/login");
await wp.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await wp.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await wp.getByRole("button", { name: "تسجيل الدخول" }).click();
await wp.waitForURL(/\/ar\/today/);
await wp.goto(BASE + "/ar/pos", { waitUntil: "load" });
await wp.waitForTimeout(1000);
await wp.locator('[data-testid^="pos-product-"]').nth(0).click();
await wp.locator('[data-testid^="pos-product-"]').nth(2).click();
await wp.waitForTimeout(700);
await wp.screenshot({ path: `${OUT}/cart-6-desktop-1440.png` });
console.log("desktop:", JSON.stringify(await wp.evaluate(() => ({
  backdrop: !!document.querySelector(".cart-backdrop"),
  sheet: !!document.querySelector(".cart-sheet"),
  inCardDisplay: (() => { const e = document.querySelector('[data-testid="pos-complete"]'); return e ? getComputedStyle(e).display : null; })(),
  sheetFooter: !!document.querySelector('[data-testid="pos-complete-sheet"]'),
  hscroll: document.documentElement.scrollWidth > window.innerWidth + 1,
}))));
await wide.close();
await b.close();
