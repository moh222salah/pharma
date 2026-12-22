import { chromium, devices } from "playwright";
const BASE = "http://127.0.0.1:3100";
const PASS = process.env.P0_OWNER_PASS;
const screens = ["today","pos","sales","stock","products","purchases","transfers","customers","shifts","returns","audit","settings"];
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
for (const w of [768, 834, 1024]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, storageState: state });
  const page = await ctx.newPage();
  const bad = [];
  for (const sc of screens) {
    const errs = [];
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.goto(`${BASE}/ar/${sc}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const de = document.documentElement;
      const wide = [...document.querySelectorAll("div,section,table,ul,ol")].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === "visible").map((e) => e.className?.toString().slice(0, 60));
      return { ovf: de.scrollWidth - de.clientWidth, wide: wide.slice(0, 3) };
    });
    if (r.ovf > 0 || r.wide.length || errs.length) bad.push({ sc, ...r, errs: errs.length });
  }
  console.log(w, bad.length ? JSON.stringify(bad) : "all screens clean");
  await ctx.close();
}
await browser.close();
