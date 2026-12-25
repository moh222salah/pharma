import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
  recordVideo: { dir: "/tmp/rec2", size: { width: 390, height: 844 } } });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos", { waitUntil: "load" });
await p.waitForSelector("[data-pos-hero]", { timeout: 20000 });
await p.waitForTimeout(1200);
const sticky = await p.evaluate(() => {
  const el = document.querySelector("[data-pos-hero]");
  const cs = getComputedStyle(el);
  return { position: cs.position, top: cs.top };
});
// A slow full scroll: the block must leave the screen, not pin.
for (let i = 0; i <= 60; i++) { await p.mouse.wheel(0, 22); await p.waitForTimeout(30); }
await p.waitForTimeout(400);
const afterScroll = await p.evaluate(() => Math.round(document.querySelector("[data-pos-hero]").getBoundingClientRect().bottom));
for (let i = 0; i <= 60; i++) { await p.mouse.wheel(0, -22); await p.waitForTimeout(25); }
await p.waitForTimeout(400);
console.log(JSON.stringify({ sticky, heroBottomAfterScroll: afterScroll }));
await ctx.close();
await b.close();
