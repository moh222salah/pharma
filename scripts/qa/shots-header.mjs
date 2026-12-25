import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
async function ctxFor(theme, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  return { ctx, p };
}
const measure = () => {
  const vis = (sel) => [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().width > 0);
  const input = vis('[data-testid="global-search-mobile-input"]') ?? vis('[data-testid="global-search"]');
  const cs = input ? getComputedStyle(input) : null;
  const r = input?.getBoundingClientRect();
  const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
  const hr = header?.getBoundingClientRect();
  const chip = input?.parentElement?.querySelector("span:last-child");
  const panel = document.querySelector("[data-search-sheet]");
  const rows = panel ? [...panel.querySelectorAll("li button")].slice(0, 3).map((b) => { const rr = b.getBoundingClientRect(); const s = getComputedStyle(b); return { h: Math.round(rr.height), bg: s.backgroundColor, radius: s.borderRadius }; }) : [];
  const doc = document.documentElement;
  return {
    inputW: r && Math.round(r.width), inputH: r && Math.round(r.height), headerW: hr && Math.round(hr.width),
    pct: hr && r ? Math.round((r.width / hr.width) * 100) : null,
    radius: cs?.borderRadius, border: cs?.borderColor, borderW: cs?.borderWidth, bg: cs?.backgroundColor, ring: cs?.boxShadow,
    chip: chip ? { w: Math.round(chip.getBoundingClientRect().width), h: Math.round(chip.getBoundingClientRect().height), text: chip.textContent } : null,
    panel: panel ? { radius: getComputedStyle(panel).borderRadius, w: Math.round(panel.getBoundingClientRect().width), shadow: getComputedStyle(panel).boxShadow.slice(0, 40) } : null,
    rows, scrollW: doc.scrollWidth, clientW: doc.clientWidth,
  };
};
for (const [tag, theme, w, h] of [["390-light", "light", 390, 844], ["390-dark", "dark", 390, 844], ["1440-light", "light", 1440, 900], ["1440-dark", "dark", 1440, 900]]) {
  const { ctx, p } = await ctxFor(theme, w, h);
  await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(3200);
  const header = await p.$("header.app-header:not([hidden])");
  const hb = await (await p.$$("header.app-header")).find(async () => true);
  // crop the visible header
  const box = await p.evaluate(() => { const hs = [...document.querySelectorAll("header.app-header")].filter((x) => x.getBoundingClientRect().width > 0); const h = hs[hs.length - 1]; const r = h.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await p.screenshot({ path: `/downloads/shots/H-${tag}-header.png`, clip: box });
  // open the palette
  await p.evaluate(() => { const i = [...document.querySelectorAll('[data-testid="global-search-mobile-input"], [data-testid="global-search"]')].find((x) => x.getBoundingClientRect().width > 0); i?.focus(); i?.click(); });
  await p.waitForTimeout(700);
  out[tag] = await p.evaluate(measure);
  await p.screenshot({ path: `/downloads/shots/H-${tag}-panel.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
