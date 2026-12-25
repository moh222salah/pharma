import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(3500);
await ctx.setOffline(true);
await p.waitForTimeout(800);
await p.click('[data-testid^="pos-product-"]');
await p.waitForTimeout(400);
await p.click('[data-testid="pos-float-cart"]');
await p.waitForTimeout(800);
const info = await p.evaluate(() => ({
  payBtn: Boolean(document.querySelector('[data-testid="pos-pay-open-mobile"]')),
  completeBtn: Boolean(document.querySelector('[data-testid="pos-complete"]')),
  paid: Boolean(document.querySelector('[data-testid="pos-paid"]')),
  cartText: document.querySelector("aside")?.innerText.slice(0, 120)
}));
const pay = await p.$('[data-testid="pos-pay-open-mobile"]');
if (pay) { await pay.click(); await p.waitForTimeout(900); }
const sheet = await p.evaluate(() => ({ sheet: Boolean(document.querySelector('[data-testid="pos-pay-sheet"]')), paidInput: Boolean(document.querySelector('[data-testid="pos-paid"]')), complete: (() => { const b = document.querySelector('[data-testid="pos-complete"]'); return b ? { disabled: b.disabled, text: b.innerText.replace(/\n+/g, " ") } : null; })() }));
if (await p.$('[data-testid="pos-paid"]')) await p.fill('[data-testid="pos-paid"]', "1000");
await p.waitForTimeout(300);
const before = await p.evaluate(() => { const b = document.querySelector('[data-testid="pos-complete"]'); return b ? b.disabled : null; });
await p.click('[data-testid="pos-complete"]').catch(e => console.log("click fail", e.message.slice(0,80)));
await p.waitForTimeout(1800);
const after = await p.evaluate(() => ({ toast: [...document.querySelectorAll(".toast, [role=status]")].map(t => t.innerText).join(" | "), body: document.body.innerText.match(/تم حفظ|حُفظ|محفوظ|المزامنة|بدون اتصال|وردية/g)?.slice(0,4) }));
const ob = await p.evaluate(() => new Promise((res) => { const r = indexedDB.open("pharma-offline"); r.onsuccess = () => { const c = r.result.transaction("outbox", "readonly").objectStore("outbox").count(); c.onsuccess = () => res(c.result); }; r.onerror = () => res(-1); }));
await p.screenshot({ path: "/downloads/shots/DIAG-390.png" });
console.log(JSON.stringify({ info, sheet, completeDisabledBefore: before, after, outbox: ob }, null, 1));
await b.close();
