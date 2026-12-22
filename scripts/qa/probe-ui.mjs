import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);
await page.goto(BASE + "/ar/today", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const bars = [...document.querySelectorAll(".col-bar")].map((el) => ({
    h: Math.round(el.getBoundingClientRect().height),
    w: Math.round(el.getBoundingClientRect().width),
    title: el.parentElement?.getAttribute("title"),
  }));
  const dock = document.querySelector("[data-testid='phone-dock'], .phone-dock, nav[class*='dock']");
  const dockBox = dock ? dock.getBoundingClientRect() : null;
  const body = document.body;
  return {
    bars,
    dock: dockBox ? { y: Math.round(dockBox.y), h: Math.round(dockBox.height), cls: dock.className.slice(0, 60) } : null,
    scrollHeight: document.documentElement.scrollHeight,
    bodyPadBottom: getComputedStyle(body).paddingBottom,
  };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
