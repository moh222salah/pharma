import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = [];
for (const theme of ["light", "dark"]) {
  for (const [w, h] of [[1440, 900], [393, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.addInitScript((t) => localStorage.setItem("pharma-theme", t), theme);
    await ctx.addCookies([{ name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
                          { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: true, sameSite: "Lax" }]);
    const p = await ctx.newPage();
    const errors = [];
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 140)); });
    await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
    await p.waitForTimeout(4000);
    const m = await p.evaluate(() => {
      const tiles = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
      const txt = tiles.map((t) => t.innerText.replace(/\n+/g, "|"));
      const names = [...document.querySelectorAll('[data-testid^="pos-product-"] .line-clamp-2')].map((e) => e.textContent.trim());
      return {
        tiles: tiles.length,
        zero: txt.filter((t) => /(^|\|)0\.00/.test(t)).length,
        out: txt.filter((t) => t.includes("غير متوفر")).length,
        dotNames: names.filter((n) => /^\./.test(n) || /\.\d/.test(n)).slice(0, 5),
        firstName: names.slice(0, 3),
        chips: [...document.querySelectorAll(".pos-rail-tools button")].map((b) => ({ text: b.innerText.replace(/\n+/g, " ").trim(), clipped: b.scrollWidth > b.clientWidth + 1 })),
        who: (document.body.innerText.match(/محمد|SALAH|Mohamed/gi) || []).slice(0, 2),
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    out.push({ theme, w, ...m, errors: errors.slice(0, 2) });
    await p.screenshot({ path: `/downloads/shots/OWNER-pos-${w}-${theme}.png` });
    await p.goto("http://localhost:3100/ar/stock", { waitUntil: "networkidle" });
    await p.waitForTimeout(2000);
    const s = await p.evaluate(() => ({ unpriced: document.body.innerText.includes("غير مسعّرة"), hscroll: document.documentElement.scrollWidth - window.innerWidth }));
    out.push({ page: "stock", theme, w, ...s });
    await p.screenshot({ path: `/downloads/shots/OWNER-stock-${w}-${theme}.png` });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1));
await b.close();
