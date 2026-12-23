import { chromium, devices } from "playwright";
const BASE = "https://pharma-phi-three.vercel.app";
const PASS = process.env.P0_OWNER_PASS;
const out = {};
const b = await chromium.launch();
const seed = await b.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 } });
const p0 = await seed.newPage();
await p0.goto(`${BASE}/ar/login`, { waitUntil: "domcontentloaded" });
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(PASS);
await p0.getByRole("button", { name: "تسجيل الدخول" }).click();
await p0.waitForURL(/\/ar\/(today|pos|shifts)/, { timeout: 45000 });
const state = await seed.storageState(); await seed.close();

// 1024 POS: six across, titles uncut
{
  const ctx = await b.newContext({ viewport: { width: 1024, height: 900 }, storageState: state });
  await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
  const page = await ctx.newPage();
  const errs = []; page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(1200);
  out.pos1024 = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const cut = cards.filter((c) => { const t = c.querySelector("span.line-clamp-2"); return t && t.scrollHeight > t.clientHeight + 1; }).length;
    const rows = {}; cards.forEach((c) => { const r = c.getBoundingClientRect(); (rows[Math.round(r.y)] ||= []).push(1); });
    return { cards: cards.length, cols: rows[Object.keys(rows)[0]].length, cut, heights: [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().height)))], widths: [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().width)))] };
  });
  out.pos1024.errors = errs.length;
  await page.screenshot({ path: "/downloads/shots/vl-pos-1024.png" });
  await ctx.close();
}
// 390 POS
{
  const ctx = await b.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, storageState: state });
  await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
  const page = await ctx.newPage();
  await page.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(1000);
  out.pos390 = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const rows = {}; cards.forEach((c) => { const r = c.getBoundingClientRect(); (rows[Math.round(r.y)] ||= []).push(1); });
    const cut = cards.filter((c) => { const t = c.querySelector("span.line-clamp-2"); return t && t.scrollHeight > t.clientHeight + 1; }).length;
    return { cols: rows[Object.keys(rows)[0]].length, cut, ovf: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  await page.screenshot({ path: "/downloads/shots/vl-pos-390.png" });
  // drawer groups + today markers
  await page.goto(`${BASE}/ar/today`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const body = await page.locator("body").innerText();
  out.today = { walletLine: /محفظة|آجل|بطاقات/.test(body), bodySample: body.slice(0, 260).replace(/\n/g, " | ") };
  await page.screenshot({ path: "/downloads/shots/vl-today-390.png" });
  await page.getByTestId("header-menu").click().catch(() => {});
  await page.waitForTimeout(600);
  out.drawer = await page.evaluate(() => [...document.querySelectorAll(".side-group")].map((e) => e.textContent.trim()));
  await page.screenshot({ path: "/downloads/shots/vl-drawer-390.png" });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
