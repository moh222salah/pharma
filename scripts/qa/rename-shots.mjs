import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "dd7bab47-779d-4575-9c58-cf0ddd4d1946";
const b = await chromium.launch();
const out = {};
for (const [w, h, tag] of [[390, 844, "390"], [1440, 900, "1440"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: BR, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(1800);
  out[tag] = await p.evaluate(() => {
    const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    return { brand: header?.querySelector('[data-testid="header-brand"]')?.textContent?.trim(), hero: document.querySelector("[data-pos-hero]")?.innerText?.split("\n").slice(0, 3) };
  });
  await p.screenshot({ path: `/downloads/shots/RENAME-${tag}-page.png` });
  await ctx.close();
}
// the receipt header of an existing sale in that branch
const ctx = await b.newContext({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: BR, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/receipt/7be5c059-6e58-456b-a77b-8d5ba0355a5c", { waitUntil: "networkidle" });
await p.waitForTimeout(1200);
out.receipt = (await p.textContent('[data-testid="receipt-card"]')).replace(/\s+/g, " ").slice(0, 160);
await p.screenshot({ path: "/downloads/shots/RENAME-receipt.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
