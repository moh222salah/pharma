import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);
await page.goto(BASE + "/ar/today", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const clipped = (el) => el && el.scrollWidth > el.clientWidth + 1;
  const badge = document.querySelector("[data-testid='pending-badge'], .badge-ok, .badge-muted, .badge-warn");
  const rows = [...document.querySelectorAll("section")].map((s) => s.querySelector("h2")?.textContent?.trim()).filter(Boolean);
  const overlaps = [];
  for (const li of document.querySelectorAll("li")) {
    const kids = [...li.children];
    if (kids.length < 2) continue;
    const a = kids[0].getBoundingClientRect(), c = kids[kids.length - 1].getBoundingClientRect();
    const xOverlap = a.right > c.left + 1 && a.left < c.right - 1;
    const yOverlap = a.bottom > c.top + 1 && a.top < c.bottom - 1;
    if (xOverlap && yOverlap) overlaps.push(li.textContent.trim().slice(0, 30));
  }
  return {
    badgeText: badge?.textContent?.trim(),
    badgeClipped: clipped(badge),
    sections: rows,
    overlappingRows: overlaps,
    hscroll: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: "/downloads/shots/motion-today-390.png", fullPage: true });
// a true-size crop of the header and of the near-expiry card for a close look
await page.screenshot({ path: "/downloads/shots/crop-header.png", clip: { x: 0, y: 0, width: 390, height: 70 } });
const expSec = page.locator('section:has(h2:text-is("أصناف قاربت على الانتهاء"))').first();
await expSec.screenshot({ path: "/downloads/shots/crop-expiry.png" });
const recentSec = page.locator('section:has(h2:text-is("أحدث الفواتير"))').first();
await recentSec.screenshot({ path: "/downloads/shots/crop-recent.png" });
await b.close();
