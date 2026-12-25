import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname;
const secure = host !== "localhost";
const b = await chromium.launch();
const out = {};
for (const theme of ["light", "dark"]) {
  for (const [locale, w, h] of [["ar", 390, 844], ["en", 390, 844], ["ar", 412, 915], ["en", 412, 915], ["ar", 1440, 900], ["en", 1440, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme });
    await ctx.addCookies([
      { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
      { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
    ]);
    await ctx.addInitScript((t) => { try { localStorage.setItem("pharma-theme", t); } catch {} }, theme);
    const p = await ctx.newPage();
    await p.goto(`${base}/${locale}/pos`, { waitUntil: "load" });
    await p.waitForSelector("[data-pos-hero]", { timeout: 20000 });
    await p.waitForTimeout(1500);
    const tag = `${theme}-${locale}-${w}`;
    out[tag] = {
      hero: await p.$eval("[data-pos-hero]", (e) => { const r = e.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width) }; }),
      scrollW: await p.evaluate(() => document.documentElement.scrollWidth),
    };
    await p.screenshot({ path: `/downloads/shots/P-${tag}.png` });
    await ctx.close();
  }
}
console.log(JSON.stringify(out));
await b.close();
