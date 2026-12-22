import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();
const errors = [];
async function login(ctx) {
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);
  return page;
}

// phone
const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await login(m);
await p.waitForTimeout(900);
await p.screenshot({ path: `${OUT}/p1b-header-390.png` });
const headerControls = await p.evaluate(() => [...document.querySelectorAll("header button, header a")].map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim()).filter(Boolean));
console.log("phone header controls:", JSON.stringify(headerControls));

await p.getByTestId("global-search-mobile").click();
await p.waitForTimeout(400);
await p.getByTestId("global-search-mobile-input").fill("هدى");
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/p1b-search-name-390.png` });
console.log("name hits:", JSON.stringify((await p.locator("div.fixed button").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim()).slice(0,3)));
await p.getByTestId("global-search-mobile-input").fill("01000000001");
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/p1b-search-phone-390.png` });
console.log("phone hits:", JSON.stringify((await p.locator("div.fixed button").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim()).slice(0,3)));

// back gesture closes the sheet
await p.goBack();
await p.waitForTimeout(500);
console.log("sheet after back:", await p.getByTestId("global-search-mobile-input").count());
await p.screenshot({ path: `${OUT}/p1b-after-back-390.png` });

// menu sheet carries the controls
await p.getByTestId("header-menu").click();
await p.waitForTimeout(600);
await p.screenshot({ path: `${OUT}/p1b-menu-390.png` });
console.log("menu controls:", JSON.stringify((await p.locator('[role="dialog"] button, [role="dialog"] a').allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim()).filter(Boolean).slice(-6)));
await m.close();

// laptop
const w = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const wp = await login(w);
await wp.waitForTimeout(900);
await wp.screenshot({ path: `${OUT}/p1b-header-1440.png` });
const bar = await wp.evaluate(() => {
  const h = document.querySelector("header");
  const kids = [...h.children].map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width) }; });
  return { headerWidth: Math.round(h.getBoundingClientRect().width), kids };
});
console.log("1440 bar geometry:", JSON.stringify(bar));
await w.close();
console.log("console errors:", errors.length, errors.slice(0, 3));
await b.close();
