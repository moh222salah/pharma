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
for (const screen of ["today", "availability"]) {
  await page.goto(`${BASE}/ar/${screen}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const out = await page.evaluate(() => [...document.querySelectorAll("button, a, input, select")].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44) && !el.closest("table") && !el.closest("nav");
  }).map((el) => ({ tag: el.tagName, text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 40), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height), cls: el.className.toString().slice(0, 60) })));
  console.log(screen, JSON.stringify(out, null, 1));
}
await b.close();
