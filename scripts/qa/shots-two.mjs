import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = [];
for (const theme of ["light", "dark"]) {
  for (const [w, h] of [[1440, 900], [393, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => localStorage.setItem("pharma-theme", t), theme);
    await ctx.addCookies([
      { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
      { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    ]);
    const p = await ctx.newPage();
    const errors = [];
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 120)); });
    await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
    await p.waitForTimeout(4000);
    const cashier = await p.evaluate(() => {
      const tiles = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
      const grid = tiles[0]?.parentElement;
      return {
        tiles: tiles.length,
        cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        badges: tiles.filter((t) => /المتاح/.test(t.innerText)).length,
        out: tiles.filter((t) => t.innerText.includes("غير متوفر")).length,
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await p.screenshot({ path: `/downloads/shots/TWO-pos-${w}-${theme}.png` });
    await p.goto(`${base}/ar/products`, { waitUntil: "networkidle" });
    await p.waitForTimeout(3500);
    const items = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid^="catalogue-card-"]')];
      const grid = cards[0]?.parentElement;
      const hero = document.querySelector(".hero");
      return {
        cards: cards.length,
        cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        hero: Boolean(hero),
        table: document.querySelectorAll('table[data-table="products"]').length,
        editButtons: document.querySelectorAll('[data-testid^="catalogue-edit-"]').length,
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await p.screenshot({ path: `/downloads/shots/TWO-items-${w}-${theme}.png` });
    out.push({ theme, w, cashier, items, errors: errors.slice(0, 2) });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1));
await b.close();
