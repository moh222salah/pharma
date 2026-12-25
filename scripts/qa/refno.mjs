import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
const out = {};
const cards = await p.$$('[data-testid^="pos-product-"]');
await cards[0].click(); await p.waitForTimeout(300);
await p.click('[data-testid="pos-float-cart"]'); await p.waitForTimeout(500);
await p.click('[data-testid="pos-pay-open"]'); await p.waitForTimeout(600);
out.cash = await p.textContent('[data-testid="pos-sale-ref"]');
await p.screenshot({ path: "/downloads/shots/RF-cash.png" });
await p.click('[data-testid="pos-pay-card"]'); await p.waitForTimeout(400);
out.card = await p.textContent('[data-testid="pos-sale-ref"]');
out.cardStable = out.cash === out.card;
out.approvalFieldVisible = await p.isVisible('[data-testid="pos-ref"]');
out.completeEnabled = await p.isEnabled('[data-testid="pos-complete"]');
await p.screenshot({ path: "/downloads/shots/RF-card.png" });
// close and reopen: the next sale gets the next number
await p.locator('[data-testid="pos-pay-sheet"] button').first().click(); await p.waitForTimeout(500);
await p.click('[data-testid="pos-pay-open"]'); await p.waitForTimeout(600);
out.second = await p.textContent('[data-testid="pos-sale-ref"]');
// a reload is a restart: the counter keeps going, it does not start over
await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(1500);
await (await p.$$('[data-testid^="pos-product-"]'))[0].click(); await p.waitForTimeout(250);
await p.click('[data-testid="pos-float-cart"]'); await p.waitForTimeout(400);
await p.click('[data-testid="pos-pay-open"]'); await p.waitForTimeout(600);
out.afterReload = await p.textContent('[data-testid="pos-sale-ref"]');
out.storage = await p.evaluate(() => ({ code: localStorage.getItem("pharma-device-code"), counters: Object.keys(localStorage).filter((k) => k.startsWith("pharma-ref-counter:")).map((k) => `${k}=${localStorage.getItem(k)}`) }));
out.allDifferent = new Set([out.cash, out.second, out.afterReload]).size === 3;
console.log(JSON.stringify(out, null, 1));
await b.close();
