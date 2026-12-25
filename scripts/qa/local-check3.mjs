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
  for (const i of await p.$$(sel)) if (await i.isVisible()) { await i.click(); break; }
  await p.waitForTimeout(800);
  out[tag] = await p.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width > 0);
    const input = vis('[data-testid="global-search-mobile-input"]') ?? vis('[data-testid="global-search"]');
    const panel = vis("[data-search-sheet]") ?? vis('[data-testid="search-desktop-panel"]');
    const close = panel?.querySelector('[data-testid="search-sheet-close"]');
    const ir = input?.getBoundingClientRect(), pr = panel?.getBoundingClientRect(), cr = close?.getBoundingClientRect();
    const row = panel?.querySelector("li button");
    const nameEl = row?.querySelector("span.font-semibold");
    const groupEl = nameEl?.parentElement?.querySelector("span.text-muted") ?? nameEl?.nextElementSibling;
    const nr = nameEl?.getBoundingClientRect(), gr = groupEl?.getBoundingClientRect();
    return {
      inputW: ir && Math.round(ir.width), inputH: ir && Math.round(ir.height),
      panelTitleText: panel?.innerText.split("\n")[0] ?? null,
      panel: pr && { w: Math.round(pr.width), h: Math.round(pr.height), top: Math.round(pr.top), right: Math.round(window.innerWidth - pr.right) },
      fieldRight: ir && Math.round(window.innerWidth - ir.right),
      edgeGap: pr && ir ? Math.round(window.innerWidth - pr.right) - Math.round(window.innerWidth - ir.right) : null,
      gapUnderField: pr && ir ? Math.round(pr.top - ir.bottom) : null,
      close: cr && { w: Math.round(cr.width), h: Math.round(cr.height) },
      rowInline: nr && gr ? { nameEnd: Math.round(window.innerWidth - nr.left), groupEnd: Math.round(window.innerWidth - gr.right), sameLine: Math.abs((nr.top + nr.height / 2) - (gr.top + gr.height / 2)) < 3, distance: Math.round(nr.left - gr.right) } : null,
      rowH: row ? Math.round(row.getBoundingClientRect().height) : null,
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });
  await p.screenshot({ path: `/downloads/shots/N-${tag}.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
