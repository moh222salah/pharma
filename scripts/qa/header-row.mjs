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
    const hr = header?.getBoundingClientRect();
    const input = [...document.querySelectorAll('[data-testid="global-search-mobile-input"], [data-testid="global-search"]')].find((x) => x.getBoundingClientRect().width > 0);
    const ir = input?.getBoundingClientRect();
    const kids = [...(header?.querySelectorAll("button, input, a") ?? [])].filter((x) => x.getBoundingClientRect().width > 0).map((x) => { const r = x.getBoundingClientRect(); return { t: x.getAttribute("data-testid") ?? x.tagName, w: Math.round(r.width), h: Math.round(r.height) }; });
    const rows = new Set([...(header?.querySelectorAll("button, input, a") ?? [])].map((x) => Math.round(x.getBoundingClientRect().top / 10)));
    return {
      headerH: hr && Math.round(hr.height), headerW: hr && Math.round(hr.width),
      inputW: ir && Math.round(ir.width), inputH: ir && Math.round(ir.height), placeholder: input?.placeholder,
      kids, visualRows: rows.size,
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });
  const box = await p.evaluate(() => { const hs = [...document.querySelectorAll("header.app-header")].filter((x) => x.getBoundingClientRect().width > 0); const h = hs[hs.length - 1]; const r = h.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await p.screenshot({ path: `/downloads/shots/R-${tag}-closed.png`, clip: box });
  await p.screenshot({ path: `/downloads/shots/R-${tag}-page.png` });
  for (const i of await p.$$('[data-testid="global-search-mobile-input"], [data-testid="global-search"]')) if (await i.isVisible()) { await i.click(); break; }
  await p.waitForTimeout(700);
  const pb = await p.evaluate(() => { const pl = document.querySelector("[data-search-sheet]") ?? document.querySelector('[data-testid="search-desktop-panel"]'); const r = pl?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, rows: pl.querySelectorAll("li").length } : null; });
  out[tag].panel = pb;
  await p.screenshot({ path: `/downloads/shots/R-${tag}-open.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
