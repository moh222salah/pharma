import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const OUT = "/downloads/shots";
const b = await chromium.launch();
const errors = [];
async function login(ctx, w) {
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "/ar/login");
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/ar\/today/);
  await page.waitForTimeout(900);
  return page;
}
const geom = (p) => p.evaluate(() => {
  const h = document.querySelector("header.app-header");
  const vis = [...h.querySelectorAll("button,a")].filter(x=>x.offsetParent!==null)
    .map(x=>{const r=x.getBoundingClientRect();return {l:(x.getAttribute("aria-label")||x.innerText||"").trim().slice(0,26),x:Math.round(r.x),w:Math.round(r.width),h:Math.round(r.height)};});
  const kids=[...h.children].map(c=>{const r=c.getBoundingClientRect();return {x:Math.round(r.x),w:Math.round(r.width),disp:getComputedStyle(c).display};});
  return {headerW:Math.round(h.getBoundingClientRect().width), vis, kids,
    hiddenControls: [...h.querySelectorAll("button,a")].filter(x=>x.offsetParent===null).map(x=>(x.getAttribute("aria-label")||x.innerText||"").trim()).slice(0,10)};
});
// ---- 390
const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await login(m, 390);
await p.screenshot({ path: `${OUT}/p1c-header-390.png` });
console.log("390:", JSON.stringify(await geom(p)));

await p.getByTestId("global-search-mobile").click();
await p.waitForTimeout(350);
await p.getByTestId("global-search-mobile-input").fill("هدى");
await p.waitForTimeout(700);
await p.screenshot({ path: `${OUT}/p1c-search-name-390.png` });
const hits1 = (await p.locator("div.fixed button").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim()).filter(Boolean);
console.log("name hits:", JSON.stringify(hits1.slice(0,4)));
await p.getByTestId("global-search-mobile-input").fill("01000000001");
await p.waitForTimeout(700);
await p.screenshot({ path: `${OUT}/p1c-search-phone-390.png` });
const hits2 = (await p.locator("div.fixed button").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim()).filter(Boolean);
console.log("phone hits:", JSON.stringify(hits2.slice(0,4)));
const sheetBox = await p.evaluate(()=>{const s=document.querySelector("div.fixed"); if(!s) return null; const r=s.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),z:getComputedStyle(s).zIndex};});
console.log("sheet:", JSON.stringify(sheetBox));
await p.goBack();
await p.waitForTimeout(450);
console.log("sheet after back:", await p.getByTestId("global-search-mobile-input").count());

// menu sheet
await p.getByTestId("header-menu").click();
await p.waitForTimeout(450);
await p.screenshot({ path: `${OUT}/p1c-menu-390.png` });
console.log("menu controls:", JSON.stringify((await p.locator("div.fixed button, div.fixed a").allInnerTexts()).map(t=>t.replace(/\s+/g," ").trim()).filter(Boolean)));
await p.keyboard.press("Escape");
await p.waitForTimeout(300);
await m.close();

// ---- 1440
const d = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const q = await login(d, 1440);
await q.screenshot({ path: `${OUT}/p1c-header-1440.png`, clip: { x: 0, y: 0, width: 1440, height: 120 } });
console.log("1440:", JSON.stringify(await geom(q)));
await d.close();
console.log("console errors:", errors.length, errors.slice(0,3));
await b.close();
