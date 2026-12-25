import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
for (const [w, h, theme] of [[390, 844, "light"], [390, 844, "dark"], [360, 800, "light"], [360, 800, "dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(1800);
  out[`${w}-${theme}`] = await p.evaluate(() => {
    const R = (el) => el ? Math.round(el.getBoundingClientRect().height) : null;
    const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const lane = document.querySelector(".bottom-lane");
    const dock = document.querySelector(".dock");
    const hero = document.querySelector("[data-pos-hero]");
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')].filter((x) => x.getBoundingClientRect().width > 0);
    const vh = innerHeight, laneTop = lane.getBoundingClientRect().top;
    const visible = cards.filter((c) => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= laneTop; }).length;
    const heights = cards.slice(0, 6).map((c) => Math.round(c.getBoundingClientRect().height));
    return { header: R(header), dock: R(dock), lane: R(lane), hero: R(hero), card: R(cards[0]), cardHeights: heights, cardW: Math.round(cards[0].getBoundingClientRect().width), visible, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, floatOverlaps: (() => { const f = document.querySelector('[data-testid="pos-float-cart"]'); if (!f) return null; const fr = f.getBoundingClientRect(); const hit = cards.filter((c) => { const r = c.getBoundingClientRect(); return !(r.bottom < fr.top || r.top > fr.bottom || r.right < fr.left || r.left > fr.right); }).length; return hit; })() };
  });
  await p.screenshot({ path: `/downloads/shots/SP-${w}-${theme}-after.png` });
  await ctx.close();
}
fs.writeFileSync("/tmp/space-after2.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
