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
  const els = document.elementsFromPoint(200, 70).slice(0, 4).map((e) => ({ tag: e.tagName, cls: e.className?.toString().slice(0, 120), cs: (() => { const s = getComputedStyle(e); return { bg: s.backgroundColor, bt: s.borderTopWidth + " " + s.borderTopColor, sh: s.boxShadow.slice(0, 80) }; })() }));
  const d = document.querySelector('[role="dialog"]');
  const first = d?.querySelector(".card");
  return { els, firstCard: first?.className.toString().slice(0, 160), firstCardCS: first ? { bt: getComputedStyle(first).borderTopWidth + " " + getComputedStyle(first).borderTopColor, sh: getComputedStyle(first).boxShadow.slice(0, 120), bg: getComputedStyle(first).backgroundColor } : null };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
