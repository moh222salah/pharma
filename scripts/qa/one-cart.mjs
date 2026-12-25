import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";
const b = await chromium.launch();
const out = {};
for (const [locale, tag] of [["ar", "1440-ar"], ["en", "1440-en"]]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: BR, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(2000);
  const cards = await p.$$('[data-testid^="pos-product-"]');
  for (const c of cards.slice(0, 2)) { await c.click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(500);
  out[tag] = await p.evaluate(() => {
    const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const headerCarts = [...(header?.querySelectorAll("svg, a, button") ?? [])].filter((el) => /cart|pos/.test(el.getAttribute("data-testid") ?? "") || /سلة/.test(el.getAttribute("aria-label") ?? "")).length;
    const corner = document.querySelector('[data-testid="pos-cart-toggle"]');
    const r = corner?.getBoundingClientRect();
    return {
      headerCartControls: headerCarts,
      corner: r ? { x: Math.round(r.x), bottom: Math.round(innerHeight - r.bottom), w: Math.round(r.width) } : null,
      cornerOnLeft: r ? r.x < innerWidth / 2 : null,
      brand: (document.querySelector('[data-testid="header-brand-desktop"]')?.innerText ?? "").replace(/\s+/g, " ").trim(),
    };
  });
  await p.screenshot({ path: `/downloads/shots/OC-${tag}.png` });
  // the corner control opens the drawer
  await p.click('[data-testid="pos-cart-toggle"]');
  await p.waitForTimeout(900);
  out[tag].drawerOpen = await p.isVisible('[role="dialog"]');
  await p.screenshot({ path: `/downloads/shots/OC-${tag}-drawer.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
