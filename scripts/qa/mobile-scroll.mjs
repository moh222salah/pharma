import { chromium } from "playwright";
import fs from "node:fs";
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname;
const secure = host !== "localhost";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
  recordVideo: { dir: "/tmp/rec2", size: { width: 390, height: 844 } } });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
  { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
]);
const seed = () => new Promise((res) => {
  const req = indexedDB.open("pharma-offline", 1);
  req.onupgradeneeded = () => {
    const d = req.result;
    if (!d.objectStoreNames.contains("catalog")) d.createObjectStore("catalog");
    if (!d.objectStoreNames.contains("outbox")) d.createObjectStore("outbox", { keyPath: "client_id" });
    if (!d.objectStoreNames.contains("returns")) d.createObjectStore("returns", { keyPath: "client_id" });
    if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
  };
  req.onsuccess = () => {
    const tx = req.result.transaction("meta", "readwrite");
    tx.objectStore("meta").put({ id: "local-shift", opened_at: "2026-12-25T23:08:00.000Z", opening_cash: 0 }, "shift");
    tx.oncomplete = () => res(true);
  };
});
await ctx.addInitScript(seed);
const p = await ctx.newPage();
await p.goto(`${base}/ar/pos`, { waitUntil: "load" });
await p.waitForSelector("[data-pos-hero]", { timeout: 20000 });
await p.waitForSelector(".pos-card", { timeout: 20000 });
await p.waitForTimeout(1800);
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
