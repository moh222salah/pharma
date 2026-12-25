import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
await p.click('[data-testid="pos-cart-toggle"]');
await p.waitForTimeout(700);
const info = await p.evaluate(() => {
  const d = document.querySelector('[role="dialog"]');
  const card = d.querySelector(".card");
  const cs = getComputedStyle(card, "::before");
  const cs2 = getComputedStyle(card, "::after");
  const r = card.getBoundingClientRect();
  return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, before: { c: cs.content, bg: cs.backgroundImage.slice(0,120), h: cs.height, w: cs.width, top: cs.top }, after: { c: cs2.content, bg: cs2.backgroundImage.slice(0,120), h: cs2.height }, active: document.activeElement?.outerHTML.slice(0,160) };
});
console.log(JSON.stringify(info, null, 1));
const r = await p.evaluate(() => { const c = document.querySelector('[role="dialog"] .card').getBoundingClientRect(); return { x: c.x, y: c.y - 8, width: c.width, height: 40 }; });
await p.screenshot({ path: "/downloads/shots/crop-strip.png", clip: r });
await b.close();
