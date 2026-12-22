import { chromium, devices } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const PASS = process.env.P0_OWNER_PASS;
const widths = [360, 390, 430, 767, 768, 834, 1024, 1440];
const rows = [];
const browser = await chromium.launch();
const seed = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
const p0 = await seed.newPage();
await p0.goto(`${BASE}/ar/login`, { waitUntil: "domcontentloaded" });
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(PASS);
await p0.getByRole("button", { name: "تسجيل الدخول" }).click();
await p0.waitForURL(/\/ar\/(today|pos|shifts)/, { timeout: 30000 });
const state = await seed.storageState();
await seed.close();
for (const w of widths) {
  const isPhone = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: isPhone ? 844 : 900 }, isMobile: isPhone, hasTouch: isPhone, deviceScaleFactor: isPhone ? 2 : 1, storageState: state });
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(`${BASE}/ar/today`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const vis = (el) => { if (!el) return "absent"; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return (s.display !== "none" && r.height > 0) ? "SHOWN" : "hidden"; };
    return { cw: document.documentElement.clientWidth, meta: document.querySelector('meta[name="viewport"]')?.content ?? "MISSING",
      laptop: vis(document.querySelectorAll("header.app-header")[0]), phone: vis(document.querySelectorAll("header.app-header")[1]),
      dock: vis(document.querySelector(".dock")), aside: vis(document.querySelector("aside.side")),
      ovf: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  rows.push({ w, ...m, errs: errs.length });
  await page.screenshot({ path: `/downloads/shots/bp-${w}.png` });
  await ctx.close();
}
console.log("w | clientW | laptopHdr | phoneHdr | dock | aside | ovf | errs | meta");
for (const r of rows) console.log(`${r.w} | ${r.cw} | ${r.laptop} | ${r.phone} | ${r.dock} | ${r.aside} | ${r.ovf} | ${r.errs} | ${r.meta}`);
await browser.close();
