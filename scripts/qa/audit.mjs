/**
 * Layout audit: horizontal scroll and touch targets on every screen at four widths.
 *   P0_OWNER_PASS=... node scripts/qa/audit.mjs
 */
import { chromium } from "@playwright/test";

const BASE = process.env.PW_BASE_URL ?? "https://pharma-phi-three.vercel.app";
const screens = ["today", "pos", "sales", "returns", "products", "stock", "customers", "labels", "shifts", "transfers", "purchases", "reports", "print", "users", "audit"];
const widths = [360, 390, 768, 1440];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 80)); });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 80)));
await page.goto(`${BASE}/ar/login`);
await page.getByLabel("البريد الإلكتروني").fill(process.env.P0_OWNER ?? "p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS ?? "");
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);

const overflow = [];
const small = [];
for (const width of widths) {
  await page.setViewportSize({ width, height: 900 });
  for (const screen of screens) {
    await page.goto(`${BASE}/ar/${screen}`);
    await page.waitForLoadState("networkidle");
    const r = await page.evaluate(() => {
      const vw = window.innerWidth;
      const smalls = [...document.querySelectorAll("button,a,input,select,[role=button]")]
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && (b.height < 44 || b.width < 24);
        })
        .slice(0, 3)
        .map((el) => `${el.tagName}.${(el.className || "").toString().slice(0, 30)} h=${Math.round(el.getBoundingClientRect().height)}`);
      return { over: document.documentElement.scrollWidth > vw + 1 || Math.abs(window.scrollX) > 1, smalls };
    });
    if (r.over) overflow.push(`${width}/${screen}`);
    if (r.smalls.length) small.push(`${width}/${screen}: ${r.smalls.join(", ")}`);
  }
}
console.log("overflow:", overflow.length ? overflow.join(" | ") : "none");
console.log("small targets:", small.length ? small.join("\n") : "none");
console.log("console errors:", errors.length ? [...new Set(errors)].join(" | ") : "none");
await browser.close();
