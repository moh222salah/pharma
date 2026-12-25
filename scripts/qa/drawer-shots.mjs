import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
for (const [tag, w, h, theme] of [["1440-light", 1440, 900, "light"], ["1440-dark", 1440, 900, "dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(2200);
  await p.click('[data-testid^="pos-product-"]');
  await p.waitForTimeout(400);
  await p.click('[data-testid="pos-cart-toggle"]');
  await p.waitForTimeout(700);
  out[tag] = await p.evaluate(() => {
    const a = document.querySelector('[data-testid="pos-cart-close"]')?.closest("aside");
    const r = a?.getBoundingClientRect();
    const close = document.querySelector('[data-testid="pos-cart-close"]');
    const cr = close?.getBoundingClientRect();
    return {
      drawer: r && { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) },
      fullHeight: r ? Math.round(r.height) === window.innerHeight : null,
      close: cr && { w: Math.round(cr.width), h: Math.round(cr.height) },
      focused: document.activeElement?.getAttribute("data-testid"),
      bodyLocked: getComputedStyle(document.body).overflow,
      count: document.querySelector('[data-testid="pos-cart-count"]')?.textContent,
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });
  await p.screenshot({ path: `/downloads/shots/D-${tag}-drawer.png` });
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
  out[tag].closedByEsc = await p.evaluate(() => !document.querySelector('[data-testid="pos-cart-close"]')?.closest("aside")?.getBoundingClientRect().width);
  await p.screenshot({ path: `/downloads/shots/D-${tag}-after-esc.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
