import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
const out = {};
for (const [key, path] of [["pos", "/ar/pos"], ["today", "/ar/today"]]) {
  await p.goto(`${base}${path}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(3500);
  out[key] = await p.evaluate(() => {
    const doc = document.documentElement;
    const dock = document.querySelector(".dock")?.getBoundingClientRect();
    const main = document.querySelector("main")?.getBoundingClientRect();
    const h = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const input = [...document.querySelectorAll('[data-testid="global-search-mobile-input"]')].find((x) => x.getBoundingClientRect().width > 0);
    const visible = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -0.5 || r.right > 390.5); }).slice(0, 5).map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 40), left: Math.round(e.getBoundingClientRect().left), right: Math.round(e.getBoundingClientRect().right) }));
    const hr = h?.getBoundingClientRect(), ir = input?.getBoundingClientRect();
    return {
      scrollW: doc.scrollWidth, clientW: doc.clientWidth,
      mainLeft: main && Math.round(main.left),
      dock: dock && { centre: Math.round(dock.left + dock.width / 2), left: Math.round(dock.left), right: Math.round(dock.right) },
      searchInputW: ir && Math.round(ir.width), headerW: hr && Math.round(hr.width), searchPct: hr && ir ? Math.round((ir.width / hr.width) * 100) : null,
      searchCentreDiff: hr && ir ? Math.round((ir.left + ir.width / 2) - (hr.left + hr.width / 2)) : null,
      overflow: visible,
    };
  });
  await p.screenshot({ path: `/downloads/shots/FIX-390-${key}.png` });
}
console.log(JSON.stringify(out, null, 1));
await b.close();
