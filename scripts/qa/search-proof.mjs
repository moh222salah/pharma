import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/sales", { waitUntil: "networkidle" });
await p.waitForTimeout(1800);
const box = await p.$('[data-testid="global-search"]');
await box.click();
await box.type("MOH-000020", { delay: 40 });
await p.waitForTimeout(1600);
const out = {};
out.groups = await p.evaluate(() => [...document.querySelectorAll("[data-testid='search-desktop-panel'] li, [data-search-sheet] li")].map((li) => li.innerText.replace(/\s+/g, " ").slice(0, 80)).slice(0, 6));
out.panelText = await p.evaluate(() => (document.querySelector("[data-testid='search-desktop-panel'], [data-search-sheet]")?.innerText ?? "").replace(/\s+/g, " ").slice(0, 220));
await p.screenshot({ path: "/downloads/shots/SEARCH-1-results.png" });
console.log("panel open:", await p.evaluate(() => !!document.querySelector("[data-testid='search-desktop-panel']")));
const rows = await p.locator("[data-testid='search-desktop-panel'] li button").count();
out.rows = rows;
await p.locator("[data-testid='search-desktop-panel'] li button", { hasText: "MOH-000020" }).first().click();
await p.waitForTimeout(3000);
out.landedByClick = p.url();
// walk to the invoice row with the keyboard, the way a cashier does, and open it
for (let i = 0; i < 8; i++) {
  const txt = await p.evaluate(() => document.querySelector("[data-testid='search-desktop-panel'] .bg-accent\\/10")?.innerText ?? "");
  if (txt.includes("MOH-000020")) break;
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(150);
}
await p.keyboard.press("Enter");
await p.waitForTimeout(3000);
out.landed = p.url();
out.receiptHeader = await p.evaluate(() => (document.querySelector('[data-testid="receipt-card"]')?.innerText ?? "").replace(/\s+/g, " ").slice(0, 120));
await p.screenshot({ path: "/downloads/shots/SEARCH-2-receipt.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
