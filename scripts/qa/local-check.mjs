import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
for (const [tag, w, h, theme] of [["390-light", 390, 844, "light"], ["390-dark", 390, 844, "dark"], ["1440-light", 1440, 900, "light"], ["1440-dark", 1440, 900, "dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  const sel = w < 768 ? '[data-testid="global-search-mobile-input"]' : '[data-testid="global-search"]';
  const inputs = await p.$$(sel);
  for (const i of inputs) if (await i.isVisible()) { await i.click(); break; }
  await p.waitForTimeout(700);
  out[tag] = await p.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
    const input = vis('[data-testid="global-search-mobile-input"]') ?? vis('[data-testid="global-search"]');
    const panel = document.querySelector("[data-search-sheet]") ?? document.querySelector('[data-testid="search-desktop-panel"]');
    const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const ir = input?.getBoundingClientRect(), hr = header?.getBoundingClientRect(), pr = panel?.getBoundingClientRect();
    const rows = panel ? [...panel.querySelectorAll("li button")].slice(0, 2).map((x) => { const r = x.getBoundingClientRect(); return { h: Math.round(r.height), bg: getComputedStyle(x).backgroundColor }; }) : [];
    const float = document.querySelector('[data-testid="pos-float-cart"]')?.getBoundingClientRect();
    const lane = document.querySelector(".bottom-lane")?.getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')].map((c) => c.getBoundingClientRect());
    return {
      inputW: ir && Math.round(ir.width), inputH: ir && Math.round(ir.height), pct: hr && ir ? Math.round((ir.width / hr.width) * 100) : null,
      panelVisible: pr ? pr.width > 0 && pr.height > 0 : false, panel: pr && { w: Math.round(pr.width), h: Math.round(pr.height), top: Math.round(pr.top), radius: getComputedStyle(panel).borderRadius },
      rows, floatTop: float && Math.round(float.top), floatBottom: float && Math.round(float.bottom), laneTop: lane && Math.round(lane.top),
      floatInLane: float && lane ? float.top >= lane.top : null,
      floatOverCards: float ? cards.filter((c) => !(c.right < float.left || c.left > float.right || c.bottom < float.top || c.top > float.bottom)).length : null,
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });
  await p.screenshot({ path: `/downloads/shots/L-${tag}.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
