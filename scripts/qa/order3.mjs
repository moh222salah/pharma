import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";
const b = await chromium.launch();
const out = {};
async function shot(locale, w, h, tag, openPicker) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: BR, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(2000);
  // a couple of items so the cart shows a count and a total
  const cards = await p.$$('[data-testid^="pos-product-"]');
  for (const c of cards.slice(0, 2)) { await c.click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(600);
  out[tag] = await p.evaluate(() => {
    const R = (el) => el ? { x: Math.round(el.getBoundingClientRect().x), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height), bottom: Math.round(innerHeight - el.getBoundingClientRect().bottom) } : null;
    const corner = document.querySelector('[data-testid="pos-cart-toggle"]');
    const dockCart = document.querySelector(".dock-cart");
    const brand = document.querySelector('[data-testid="header-brand"]') ?? document.querySelector('[data-testid="header-brand-desktop"]');
    const dir = getComputedStyle(document.documentElement).direction;
    return {
      dir, brand: brand?.innerText?.replace(/\s+/g, " ").trim(), brandW: brand ? Math.round(brand.getBoundingClientRect().width) : null,
      corner: R(corner), cornerVisible: corner ? getComputedStyle(corner).display !== "none" : false,
      dockCart: R(dockCart), viewportW: innerWidth,
      cornerOnLeft: corner ? corner.getBoundingClientRect().x < innerWidth / 2 : null,
      dockCartOnLeft: dockCart ? dockCart.getBoundingClientRect().x < innerWidth / 2 : null,
      scrollW: document.documentElement.scrollWidth,
    };
  });
  await p.screenshot({ path: `/downloads/shots/O3-${tag}.png` });
  if (openPicker) {
    await p.click('[data-testid="header-brand"]').catch(async () => { await p.click('[data-testid="header-brand-desktop"]'); });
    await p.waitForTimeout(1200);
    out[tag].picker = await p.evaluate(() => [...document.querySelectorAll('[data-testid="branch-switcher"] .stagger-in')].map((r) => r.innerText.replace(/\s+/g, " ").slice(0, 60)));
    await p.screenshot({ path: `/downloads/shots/O3-${tag}-picker.png` });
  }
  await ctx.close();
}
await shot("ar", 390, 844, "390-ar", true);
await shot("en", 390, 844, "390-en", false);
await shot("ar", 1440, 900, "1440-ar", false);
await shot("en", 1440, 900, "1440-en", false);
console.log(JSON.stringify(out, null, 1));
await b.close();
