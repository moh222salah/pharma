import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";
const b = await chromium.launch();
const out = {};
for (const [w, h, theme, tag] of [[390, 844, "light", "390-light"], [390, 844, "dark", "390-dark"], [1440, 900, "light", "1440-light"], [1440, 900, "dark", "1440-dark"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "pharma_branch", value: BR, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("https://pharma-phi-three.vercel.app/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  out[tag] = await p.evaluate(() => ({
    url: location.href,
    header: [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0)?.querySelector('[data-testid="header-brand"]')?.textContent?.trim(),
    dockCart: !!document.querySelector(".dock-cart"),
    cards: document.querySelectorAll('[data-testid^="pos-product-"]').length,
    hero: document.querySelector("[data-pos-hero]")?.innerText?.split("\n").slice(0, 2),
  }));
  await p.screenshot({ path: `/downloads/shots/LIVE-${tag}.png` });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
