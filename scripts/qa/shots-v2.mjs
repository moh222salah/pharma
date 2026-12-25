import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = [];
for (const theme of ["light", "dark"]) {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => localStorage.setItem("pharma-theme", t), theme);
    await ctx.addCookies([
      { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
      { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    ]);
    const p = await ctx.newPage();
    const errors = [];
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 110)); });
    await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
    await p.waitForTimeout(4500);
    const m = await p.evaluate(() => {
      const grid = document.querySelector('[data-testid^="pos-product-"]')?.parentElement;
      const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
      const aside = document.querySelector('main aside, aside[data-testid], .pos-cart, section + aside');
      const asideEl = [...document.querySelectorAll("aside")].map((a) => Math.round(a.getBoundingClientRect().width));
      const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean) : [];
      const clipped = cards.slice(0, 20).filter((c) => { const n = c.querySelector(".line-clamp-2"); return n && n.scrollHeight > n.clientHeight + 2; }).length;
      return {
        cols: cols.length, colWidth: cols[0], gap: grid ? getComputedStyle(grid).gap : null,
        asideWidths: asideEl,
        cards: cards.length,
        clippedNames: clipped,
        crescent: document.querySelectorAll('.pos-add svg path[d^="M20.5"]').length,
        codeInline: document.querySelectorAll(".pos-code-inline").length,
        floatCart: Boolean(document.querySelector('[data-testid="pos-float-cart"]')),
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await p.screenshot({ path: `/downloads/shots/V2-pos-${w}-${theme}.png` });
    // open the cart on the phone and count confirm buttons
    let cart = null;
    if (w === 390) {
      await p.click('[data-testid="pos-float-cart"]');
      await p.waitForTimeout(700);
      cart = await p.evaluate(() => ({
        payOpenBtn: document.querySelectorAll('[data-testid="pos-pay-open-mobile"]').length,
        completeBtn: document.querySelectorAll('[data-testid="pos-complete"]').length,
      }));
      await p.screenshot({ path: `/downloads/shots/V2-pos-cart-390-${theme}.png` });
    }
    await p.goto(`${base}/ar/today`, { waitUntil: "networkidle" });
    await p.waitForTimeout(3000);
    const today = await p.evaluate(() => ({ text: document.body.innerText.slice(0, 60).replace(/\n/g, " | "), error: document.body.innerText.includes("Application error") }));
    await p.screenshot({ path: `/downloads/shots/V2-today-${w}-${theme}.png` });
    out.push({ theme, w, ...m, cart, today, errors: errors.slice(0, 2) });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1));
await b.close();
