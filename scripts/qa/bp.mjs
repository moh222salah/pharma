import { chromium, devices } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const PASS = process.env.P0_OWNER_PASS;
const widths = [360, 390, 430, 767, 768, 834, 1024, 1440];
const out = {};
const browser = await chromium.launch();

async function login(ctx) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/ar/login`, { waitUntil: "domcontentloaded" });
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(PASS);
  await p.getByRole("button", { name: "تسجيل الدخول" }).click();
  await p.waitForURL(/\/ar\/(today|pos|shifts)/, { timeout: 30000 });
  await p.close();
  return ctx.storageState();
}

const seedCtx = await browser.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
const state = await login(seedCtx);
await seedCtx.close();

for (const w of widths) {
  const isPhone = w < 768;
  const ctx = await browser.newContext({
    viewport: { width: w, height: isPhone ? 844 : 900 },
    isMobile: isPhone, hasTouch: isPhone, deviceScaleFactor: isPhone ? 2 : 1,
    storageState: state,
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(`${BASE}/ar/today`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const vis = (el) => { if (!el) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { display: s.display, visible: s.display !== "none" && s.visibility !== "hidden" && r.height > 0, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }; };
    return {
      clientWidth: document.documentElement.clientWidth,
      innerWidth: window.innerWidth,
      metaViewport: document.querySelector('meta[name="viewport"]')?.content ?? null,
      headers: [...document.querySelectorAll("header.app-header")].map(vis),
      dock: vis(document.querySelector(".dock")),
      aside: vis(document.querySelector("aside.side")),
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      dpr: window.devicePixelRatio,
    };
  });
  out[w] = { ...m, errors: errs.length };
  await page.screenshot({ path: `/downloads/shots/bp-${w}.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
