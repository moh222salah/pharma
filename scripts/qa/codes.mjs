import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const b = await chromium.launch();
const out = {};
for (const [locale, w, h] of [["ar", 390, 844], ["ar", 1440, 900], ["en", 390, 844], ["en", 1440, 900]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto(`http://localhost:3100/${locale}/pos`, { waitUntil: "load" });
  await p.waitForTimeout(2500);
  const loading = await p.evaluate(() => document.body.innerText.includes("Loading") || document.body.innerText.includes("جار التحميل"));
  const chip = await p.evaluate(() => document.body.innerText.match(/Pharma\s*B\d/)?.[0] ?? null);
  out[`${locale}-${w}`] = { loading, chip };
  await p.screenshot({ path: `/downloads/shots/K-${locale}-${w}.png` });
  // the picker
  const brand = await p.$("[data-testid=branch-switcher], header button");
  const btns = await p.$$("header button");
  for (const btn of btns) {
    if (!(await btn.isVisible())) continue;
    const t = (await btn.innerText()).trim();
    if (/B\d|Pharma/.test(t)) { await btn.click(); break; }
  }
  await p.waitForTimeout(700);
  const codes = await p.$$eval("[role=dialog] [dir=ltr], [data-testid=branch-list] [dir=ltr]", (els) => els.map((e) => e.textContent?.trim()).filter(Boolean));
  out[`${locale}-${w}`].picker = codes.slice(0, 10);
  await p.screenshot({ path: `/downloads/shots/K-${locale}-${w}-picker.png` });
  await ctx.close();
}
// the old receipt
const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/receipt/0ecdce3f-2ac4-470c-8db2-f65bf17a854f", { waitUntil: "load" });
await p.waitForTimeout(1200);
out.receipt = await p.$eval("[data-testid=receipt-card]", (e) => e.innerText.split("\n").slice(0, 6)).catch(() => null);
await p.screenshot({ path: "/downloads/shots/K-receipt-old.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
