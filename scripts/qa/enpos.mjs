import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const b = await chromium.launch();
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: "f3159e3b-efca-4fee-9d57-041eb22e2bb7", domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/en/pos", { waitUntil: "load" });
  await p.waitForTimeout(1200);
  const nav = await p.$$eval("nav a", (as) => as.map((a) => a.textContent?.trim()).filter(Boolean));
  const title = await p.$eval("[data-hero] .hero-title", (e) => e.textContent).catch(() => null);
  console.log(w, JSON.stringify({ nav: nav.slice(0, 8), title }));
  await p.screenshot({ path: `/downloads/shots/C-${w}.png` });
  await ctx.close();
}
await b.close();
