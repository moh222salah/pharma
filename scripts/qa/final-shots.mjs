import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
for (const [tag, w, h, theme] of [["360-light", 360, 800, "light"], ["360-dark", 360, 800, "dark"], ["390-light", 390, 844, "light"], ["390-dark", 390, 844, "dark"], ["1440-light", 1440, 900, "light"], ["1440-dark", 1440, 900, "dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(2200);
  out[tag] = await p.evaluate(() => {
    const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const input = [...document.querySelectorAll('[data-testid="global-search-mobile-input"], [data-testid="global-search"]')].find((x) => x.getBoundingClientRect().width > 0);
    const brand = document.querySelector('[data-testid="header-brand"]');
    const ir = input?.getBoundingClientRect(), hr = header?.getBoundingClientRect(), brr = brand?.getBoundingClientRect();
    return {
      headerH: hr && Math.round(hr.height), brandW: brr && Math.round(brr.width), brandText: brand?.innerText.trim(),
      inputW: ir && Math.round(ir.width), placeholder: input?.placeholder,
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });
  const box = await p.evaluate(() => { const hs = [...document.querySelectorAll("header.app-header")].filter((x) => x.getBoundingClientRect().width > 0); const h = hs[hs.length - 1]; const r = h.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await p.screenshot({ path: `/downloads/shots/F-${tag}-header.png`, clip: box });
  for (const i of await p.$$('[data-testid="global-search-mobile-input"], [data-testid="global-search"]')) if (await i.isVisible()) { await i.click(); break; }
  await p.waitForTimeout(600);
  await p.screenshot({ path: `/downloads/shots/F-${tag}-open.png` });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  if (w >= 768) {
    const t = await p.$('[data-testid="rail-toggle"]');
    if (t) { await t.click(); await p.waitForTimeout(600); }
    await p.screenshot({ path: `/downloads/shots/F-${tag}-rail.png` });
    out[tag].rail = await p.evaluate(() => { const a = document.querySelector("aside.side"); const r = a?.getBoundingClientRect(); const label = document.querySelector(".nav-link .nav-label"); return { w: r && Math.round(r.width), labelVisible: label ? getComputedStyle(label).opacity : null, tips: document.querySelectorAll(".nav-link[data-tip]").length }; });
    if (t) { await t.click(); await p.waitForTimeout(600); }
    await p.screenshot({ path: `/downloads/shots/F-${tag}-side.png` });
  } else {
    await p.evaluate(() => document.querySelector('[data-testid="header-brand"]')?.click());
    await p.waitForTimeout(600);
    await p.screenshot({ path: `/downloads/shots/F-${tag}-drawer.png` });
  }
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
