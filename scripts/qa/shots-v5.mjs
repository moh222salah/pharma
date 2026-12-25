import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
async function mk(theme, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  return { ctx, p };
}
const overlapOf = () => {
  const f = document.querySelector('[data-testid="pos-float-cart"]')?.getBoundingClientRect();
  const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')].map((c) => c.getBoundingClientRect());
  return f ? { float: { x: Math.round(f.left), y: Math.round(f.top), w: Math.round(f.width), h: Math.round(f.height) }, overlaps: cards.filter((c) => !(c.right < f.left || c.left > f.right || c.bottom < f.top || c.top > f.bottom)).length } : null;
};
// 390 light
{
  const { ctx, p } = await mk("light", 390, 844);
  await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" }); await p.waitForTimeout(4000);
  out.header = await p.evaluate(() => {
    const h = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const i = document.querySelector('[data-testid="global-search-mobile-input"]');
    const hr = h?.getBoundingClientRect(), ir = i?.getBoundingClientRect();
    return { headerW: hr && Math.round(hr.width), inputW: ir && Math.round(ir.width), pct: hr && ir ? Math.round((ir.width / hr.width) * 100) : null,
      centreDiff: hr && ir ? Math.round(((ir.left + ir.width / 2) - (hr.left + hr.width / 2))) : null,
      headerControls: [...(h?.querySelectorAll("button,a") ?? [])].map((x) => x.getAttribute("data-testid")).filter(Boolean) };
  });
  out.overlapTop = await p.evaluate(overlapOf);
  await p.screenshot({ path: "/downloads/shots/N4-390-light-top.png" });
  await p.evaluate(() => window.scrollTo(0, 1400)); await p.waitForTimeout(900);
  out.overlapMid = await p.evaluate(overlapOf);
  await p.screenshot({ path: "/downloads/shots/N5-390-light-mid.png" });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
  // the search is real and instant
  await p.fill('[data-testid="global-search-mobile-input"]', "12"); await p.waitForTimeout(1400);
  out.search = await p.evaluate(() => [...document.querySelectorAll("[data-search-sheet] h4, [data-search-sheet] .text-\\[11px\\]")].map((x) => x.innerText.trim()).filter(Boolean).slice(0, 8));
  await p.screenshot({ path: "/downloads/shots/N6-390-light-search.png" });
  await p.evaluate(() => { const b = document.querySelector('[data-testid="search-sheet-close"]'); if (b) b.click(); });
  await p.waitForTimeout(400);
  // the side menu still carries theme, language and sign out
  await p.click('[data-testid="header-menu"]'); await p.waitForTimeout(700);
  out.drawer = await p.evaluate(() => { const d = document.querySelector(".drawer-panel"); return { text: d?.innerText.match(/ع|EN|تسجيل الخروج|الوضع/g)?.slice(0, 6), hasTheme: Boolean(d?.querySelector('[data-testid="theme-toggle"], .theme-toggle, button[aria-label*="الوضع"]')) }; });
  await p.screenshot({ path: "/downloads/shots/N7-390-drawer.png" });
  await ctx.close();
}
// 390 dark
{
  const { ctx, p } = await mk("dark", 390, 844);
  await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" }); await p.waitForTimeout(3500);
  await p.screenshot({ path: "/downloads/shots/N8-390-dark-top.png" });
  await ctx.close();
}
// 1440 light and dark
for (const theme of ["light", "dark"]) {
  const { ctx, p } = await mk(theme, 1440, 900);
  await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" }); await p.waitForTimeout(3500);
  out["row" + theme] = await p.evaluate(() => [...document.querySelectorAll('[data-testid^="pos-product-"]')].slice(0, 8).map((c) => {
    const t = c.querySelector(".pos-type")?.getBoundingClientRect(), k = c.querySelector(".pos-code-inline")?.getBoundingClientRect();
    return t && k ? Math.round(Math.abs((t.top + t.height / 2) - (k.top + k.height / 2))) : null;
  }));
  await p.screenshot({ path: `/downloads/shots/N9-1440-${theme}.png` });
  await ctx.close();
}
// the catalogue card: star stays, the status word is gone
{
  const { ctx, p } = await mk("light", 390, 844);
  await p.goto(`${base}/ar/products`, { waitUntil: "networkidle" }); await p.waitForTimeout(3500);
  out.items = await p.evaluate(() => ({ activeWords: (document.body.innerText.match(/مُفعّل/g) ?? []).length, stars: document.querySelectorAll(".pos-star").length, cards: document.querySelectorAll('[data-testid^="catalogue-"]').length }));
  await p.screenshot({ path: "/downloads/shots/N10-390-items.png" });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
