import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";
const BASE = "https://pharma-phi-three.vercel.app";
const b = await chromium.launch();
const out = {};
for (const [locale, w, h, tag] of [["ar", 390, 844, "390-ar"], ["en", 390, 844, "390-en"], ["ar", 1440, 900, "1440-ar"], ["en", 1440, 900, "1440-en"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "pharma_branch", value: BR, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/${locale}/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  const cards = await p.$$('[data-testid^="pos-product-"]');
  for (const c of cards.slice(0, 2)) { await c.click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(500);
  out[tag] = await p.evaluate(() => {
    const brand = document.querySelector('[data-testid="header-brand"], [data-testid="header-brand-desktop"]');
    const corner = document.querySelector('[data-testid="pos-cart-toggle"]');
    const dockCart = document.querySelector(".dock-cart");
    const vis = (el) => el && el.getBoundingClientRect().width > 0;
    const r = corner?.getBoundingClientRect();
    return {
      url: location.href,
      brand: brand?.innerText.replace(/\s+/g, " ").trim(),
      cornerVisible: vis(corner), cornerLeft: r ? r.x < innerWidth / 2 : null,
      dockCart: vis(dockCart), dockLeft: vis(dockCart) ? dockCart.getBoundingClientRect().x < innerWidth / 2 : null,
      cards: document.querySelectorAll('[data-testid^="pos-product-"]').length,
      scrollW: document.documentElement.scrollWidth,
    };
  });
  await p.screenshot({ path: `/downloads/shots/LF-${tag}.png` });
  if (tag === "390-ar") {
    await p.click('[data-testid="header-brand"]');
    await p.waitForTimeout(1400);
    out.picker = await p.evaluate(() => [...document.querySelectorAll('[data-testid="branch-switcher"] .stagger-in')].map((r) => r.innerText.replace(/\s+/g, " ").trim().slice(0, 40)));
    await p.screenshot({ path: "/downloads/shots/LF-picker.png" });
  }
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
