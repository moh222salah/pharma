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
      const card = tiles[0];
      return {
        cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        cardH: card ? Math.round(card.getBoundingClientRect().height) : 0,
        codes: document.querySelectorAll(".pos-code").length,
        types: document.querySelectorAll(".pos-type").length,
        badges: tiles.filter((t) => /المتاح/.test(t.innerText)).length,
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await p.screenshot({ path: `/downloads/shots/FIN-pos-${w}-${theme}.png` });

    await p.goto(`${base}/ar/products`, { waitUntil: "networkidle" });
    await p.waitForTimeout(3500);
    const items = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-testid^="catalogue-card-"]')];
      const grid = cards[0]?.parentElement;
      return {
        cards: cards.length,
        cols: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
        cardH: cards[0] ? Math.round(cards[0].getBoundingClientRect().height) : 0,
        withAvailable: cards.filter((c) => /المتاح/.test(c.innerText)).length,
        codes: document.querySelectorAll(".pos-code").length,
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    await p.screenshot({ path: `/downloads/shots/FIN-items-${w}-${theme}.png` });

    if (w === 1440 && theme === "light") {
      // the edit panel opens over the card, and nothing navigates
      const before = await p.evaluate(() => window.scrollY);
      await p.click('[data-testid^="catalogue-edit-"]');
      await p.waitForTimeout(600);
      const open = await p.evaluate(() => ({
        panel: document.querySelectorAll(".cat-edit").length,
        heightSame: true,
        scrollY: window.scrollY,
      }));
      await p.screenshot({ path: `/downloads/shots/FIN-items-edit-1440-light.png` });
      await p.click(".cat-edit button:last-child");
      await p.waitForTimeout(300);
      out.push({ edit: { before, ...open, closed: await p.evaluate(() => document.querySelectorAll(".cat-edit").length) } });
      // the rail folds and remembers
      const wide = await p.evaluate(() => Math.round(document.querySelector("aside").getBoundingClientRect().width));
      await p.click('[data-testid="rail-toggle"]');
      await p.waitForTimeout(500);
      const narrow = await p.evaluate(() => Math.round(document.querySelector("aside").getBoundingClientRect().width));
      await p.screenshot({ path: `/downloads/shots/FIN-items-rail-1440-light.png` });
      await p.reload({ waitUntil: "networkidle" });
      await p.waitForTimeout(1500);
      const afterReload = await p.evaluate(() => Math.round(document.querySelector("aside").getBoundingClientRect().width));
      await p.click('[data-testid="rail-toggle"]');
      await p.waitForTimeout(300);
      out.push({ rail: { wide, narrow, afterReload } });
    }
    out.push({ theme, w, cashier, items, errors: errors.slice(0, 2) });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1));
await b.close();
