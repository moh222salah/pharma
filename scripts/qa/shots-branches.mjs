import { chromium } from "playwright";
import fs from "node:fs";
const pass = fs.readFileSync("/tmp/p0-owner-pass", "utf8").trim();
const theme = process.env.THEME || "light";
const branches = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => { const [code, id, name] = l.split(","); return { code, id, name }; });
const b = await chromium.launch();
const report = [];
for (const [w, h] of [[1440, 900], [393, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((t) => localStorage.setItem("pharma-theme", t), theme);
  const p = await ctx.newPage();
  const errors = [];
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  await p.goto("http://localhost:3100/ar/login", { waitUntil: "networkidle" });
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(pass);
  await p.getByRole("button", { name: "تسجيل الدخول" }).click();
  await p.waitForTimeout(3000);
  for (const br of branches) {
    await p.evaluate(async (id) => {
      await fetch("/api/branches", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ branch_id: id }) });
    }, br.id);
    await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
    await p.waitForTimeout(3500);
    const m = await p.evaluate(() => {
      const tiles = [...document.querySelectorAll('[data-testid^="pos-product-"]')];
      const txt = tiles.map((t) => t.innerText.replace(/\n+/g, "|"));
      const zero = txt.filter((t) => /(^|\|)0\.00/.test(t)).length;
      const out = txt.filter((t) => t.includes("غير متوفر")).length;
      const names = [...document.querySelectorAll('[data-testid^="pos-product-"] .line-clamp-2')].map((e) => e.getBoundingClientRect().height);
      return {
        tiles: tiles.length, zero, outOfStock: out,
        maxNameH: Math.round(Math.max(...names) * 10) / 10,
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
        sample: txt.slice(0, 2),
        loadMore: (document.body.innerText.match(/تحميل|المزيد/g) || []).length,
        total: (document.body.innerText.match(/(\d{3,4})/g) || []).slice(0, 3),
      };
    });
    report.push({ branch: br.code, w, theme, ...m });
    await p.screenshot({ path: `/downloads/shots/BR-${br.code}-${w}-${theme}.png` });
  }
  await p.goto("http://localhost:3100/ar/stock", { waitUntil: "networkidle" });
  await p.waitForTimeout(2000);
  const s = await p.evaluate(() => ({ unpriced: document.body.innerText.includes("غير مسعّرة"), hscroll: document.documentElement.scrollWidth - window.innerWidth }));
  report.push({ page: "stock", w, theme, ...s });
  await p.screenshot({ path: `/downloads/shots/BR-stock-${w}-${theme}.png` });
  report.push({ w, theme, consoleErrors: errors.length, errors: errors.slice(0, 3) });
  await ctx.close();
}
console.log(JSON.stringify(report, null, 1));
await b.close();
