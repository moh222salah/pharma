import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = "https://pharma-phi-three.vercel.app";
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const out = {};
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await p.waitForTimeout(4000);
await p.screenshot({ path: "/downloads/shots/V3-390-bar-empty.png" });
const emptyBar = await p.evaluate(() => {
  const bar = document.querySelector('[data-testid="pos-mobile-bar"]');
  const float = document.querySelector('[data-testid="pos-float-cart"]');
  const r = bar?.getBoundingClientRect(), f = float?.getBoundingClientRect();
  return { barText: bar?.innerText.replace(/\n+/g, " | "), barTop: r && Math.round(r.top), floatRect: f && { x: Math.round(f.left), y: Math.round(f.top), w: Math.round(f.width) }, overlap: r && f ? f.bottom > r.top : null };
});
// put two lines in the cart
await p.click('[data-testid^="pos-product-"]');
await p.waitForTimeout(400);
const cards = await p.$$('[data-testid^="pos-product-"]');
if (cards[2]) await cards[2].click();
await p.waitForTimeout(600);
await p.screenshot({ path: "/downloads/shots/V3-390-bar-lines.png" });
const linesBar = await p.evaluate(() => document.querySelector('[data-testid="pos-mobile-bar"]')?.innerText.replace(/\n+/g, " | "));
// open the cart, then the payment step, and count what is actually visible
await p.click('[data-testid="pos-open-cart"]');
await p.waitForTimeout(700);
const payBtn = await p.$('[data-testid="pos-pay-open-mobile"]');
if (payBtn) { await payBtn.click(); await p.waitForTimeout(900); }
const confirms = await p.evaluate(() => [...document.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); const s = getComputedStyle(b); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && /تحصيل|إتمام البيع/.test(b.innerText); }).map((b) => b.innerText.replace(/\n+/g, " ")));
await p.screenshot({ path: "/downloads/shots/V3-390-sheet.png" });
await ctx.close();

const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx2.addInitScript(() => localStorage.setItem("pharma-theme", "light"));
await ctx2.addCookies([
  { name: "pharma_session", value: token, domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "pharma-phi-three.vercel.app", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
]);
const d = await ctx2.newPage();
await d.goto(`${base}/ar/pos`, { waitUntil: "networkidle" });
await d.waitForTimeout(4000);
const baseline = await d.evaluate(() => {
  const rows = [...document.querySelectorAll(".pos-row")].slice(0, 6);
  return rows.map((r) => { const t = r.querySelector(".pos-type"), c = r.querySelector(".pos-code-inline"); const a = t?.getBoundingClientRect(), b2 = c?.getBoundingClientRect(); return a && b2 ? { typeTop: Math.round(a.top), codeTop: Math.round(b2.top), diff: Math.round(b2.top - a.top) } : null; });
});
await d.screenshot({ path: "/downloads/shots/V3-1440-row.png" });
await d.click('[data-testid="connection-dot"]');
await d.waitForTimeout(500);
const conn = await d.evaluate(() => document.querySelector('[data-testid="connection-panel"]')?.innerText.replace(/\n+/g, " | "));
await d.screenshot({ path: "/downloads/shots/V3-1440-conn.png" });
await d.keyboard.press("Escape");
await d.click("body", { position: { x: 5, y: 5 } }).catch(() => {});
// global search across the system
await d.keyboard.press("Control+k");
await d.waitForTimeout(400);
await d.keyboard.type("12");
await d.waitForTimeout(1400);
const search = await d.evaluate(() => [...document.querySelectorAll("[data-testid^='pos-'], header")].length ? (document.body.innerText.match(/المشتريات|المرتجعات|التحويل|تقارير|المبيعات|الأصناف/g) || []).slice(0, 8) : []);
await d.screenshot({ path: "/downloads/shots/V3-1440-search.png" });
console.log(JSON.stringify({ emptyBar, linesBar, confirms, baseline, conn, search }, null, 1));
await b.close();
