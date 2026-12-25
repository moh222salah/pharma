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
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 140)); });
    await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
    await p.waitForTimeout(4500);
    const m = await p.evaluate(() => {
      const tiles = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
      const txt = tiles.map((t) => t.innerText.replace(/\n+/g, "|"));
      const art = tiles.slice(0, 3).map((t) => { const a = t.querySelector(".pos-art"); const cs = a ? getComputedStyle(a) : null; return cs ? { bg: cs.backgroundImage.slice(0, 40) + "|" + cs.backgroundColor, h: Math.round(a.getBoundingClientRect().height) } : null; });
      const add = document.querySelector('[data-testid^="pos-product-"] .pos-add');
      const names = [...document.querySelectorAll('[data-testid^="pos-product-"] .line-clamp-2')].map((e) => e.textContent.trim());
      return {
        tiles: tiles.length,
        zero: txt.filter((t) => /(^|\|)0\.00/.test(t)).length,
        out: txt.filter((t) => t.includes("غير متوفر")).length,
        stock99: txt.filter((t) => /المتاح 9\d/.test(t)).length,
        art,
        addSize: add ? { w: Math.round(add.getBoundingClientRect().width), h: Math.round(add.getBoundingClientRect().height) } : null,
        dotNames: names.filter((n) => /^\./.test(n)).slice(0, 3),
        firstName: names.slice(0, 3),
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    out.push({ theme, w, ...m, errors: errors.slice(0, 2) });
    await p.screenshot({ path: `/downloads/shots/LIVE2-pos-${w}-${theme}.png` });
    await p.goto(`${base}/ar/stock`, { waitUntil: "networkidle" });
    await p.waitForTimeout(2500);
    const s = await p.evaluate(() => ({ unpriced: document.body.innerText.includes("غير مسعّرة"), hscroll: document.documentElement.scrollWidth - window.innerWidth }));
    out.push({ page: "stock", theme, w, ...s });
    await p.screenshot({ path: `/downloads/shots/LIVE2-stock-${w}-${theme}.png` });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1));
await b.close();
