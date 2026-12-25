import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = [];
for (const theme of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((t) => localStorage.setItem("pharma-theme", t), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  const errors = [];
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 120)); });
  await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(4500);
  const m = await p.evaluate(() => {
    const grid = document.querySelector('[data-testid^="pos-product-"]')?.parentElement;
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0;
    const tiles = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const nameEl = tiles[0]?.querySelector(".line-clamp-2");
    return { cols, tiles: tiles.length, nameFont: nameEl ? getComputedStyle(nameEl).fontSize : null,
      zero: tiles.filter((t) => /(^|\|)0\.00/.test(t.innerText)).length,
      out: tiles.filter((t) => t.innerText.includes("غير متوفر")).length,
      hscroll: document.documentElement.scrollWidth - window.innerWidth };
  });
  out.push({ theme, ...m, errors: errors.slice(0, 2) });
  await p.screenshot({ path: `/downloads/shots/GRID-pos-1440-${theme}.png` });
  await ctx.close();
}
console.log(JSON.stringify(out));
await b.close();
