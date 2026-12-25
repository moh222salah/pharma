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
  await p.waitForTimeout(1600);
  // fill the basket from the shelf (client-side only, nothing is written to the database)
  const cards = await p.$$('[data-testid^="pos-product-"]');
  for (const c of cards.slice(0, 3)) { await c.click(); await p.waitForTimeout(120); }
  await p.waitForTimeout(500);
  out[`${w}-${theme}`] = await p.evaluate(() => {
    const R = (el) => el ? { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) } : null;
    const dock = document.querySelector(".dock");
    const slot = document.querySelector(".dock-cart");
    const items = [...document.querySelectorAll(".dock-item")];
    const total = document.querySelector('[data-testid="pos-float-total"]');
    const count = document.querySelector('[data-testid="pos-float-count"]');
    const lane = document.querySelector(".bottom-lane");
    const cs = slot ? getComputedStyle(slot) : null;
    return {
      dock: R(dock), slot: R(slot), lane: R(lane),
      slotWidths: items.map((i) => Math.round(i.getBoundingClientRect().width)),
      slotCount: items.length + (slot ? 1 : 0),
      totalText: total?.textContent ?? null, countText: count?.textContent ?? null,
      totalBox: total ? { w: Math.round(total.getBoundingClientRect().width), scroll: total.scrollWidth, client: total.clientWidth, fs: getComputedStyle(total).fontSize } : null,
      slotInner: slot ? { client: slot.clientWidth, scroll: slot.scrollWidth } : null,
      labelsWrap: items.map((i) => { const s = i.querySelector("span:last-child"); return s ? Math.round(s.getBoundingClientRect().height) : null; }),
      labelsText: items.map((i) => i.textContent.trim()),
      dockOverlapCards: (() => { const d = dock.getBoundingClientRect(); const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')]; return cards.filter((c) => { const r = c.getBoundingClientRect(); return !(r.bottom < d.top || r.top > d.bottom); }).length; })(),
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
      accent: cs?.backgroundColor,
    };
  });
  await p.screenshot({ path: `/downloads/shots/DC-${w}-${theme}.png` });
  await ctx.close();
}
fs.writeFileSync("/tmp/dockcart.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
