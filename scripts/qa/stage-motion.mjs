import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname;
const secure = host !== "localhost";
const b = await chromium.launch();
const out = {};

// 1) Record the pointer interaction at 1440 (video, so motion can be judged).
const recCtx = await b.newContext({
  viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1,
  recordVideo: { dir: "/tmp/rec", size: { width: 1280, height: 800 } },
});
await recCtx.addCookies([
  { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
  { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
]);
const rp = await recCtx.newPage();
await rp.goto(`${base}/en/pos`, { waitUntil: "load" });
await rp.waitForSelector("[data-pos-hero]", { timeout: 20000 });
await rp.waitForTimeout(1500);
const r = await rp.$eval("[data-pos-hero]", (e) => { const x = e.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height }; });
for (let i = 0; i <= 90; i++) {
  const t = i / 90;
  await rp.mouse.move(r.x + r.w * (0.08 + 0.84 * t), r.y + r.h * (0.3 + 0.4 * Math.sin(t * Math.PI * 2)));
  await rp.waitForTimeout(28);
}
await rp.mouse.click(r.x + r.w * 0.72, r.y + r.h * 0.78);   // open the category menu
await rp.waitForTimeout(900);
await rp.mouse.move(r.x + r.w * 0.4, r.y + r.h * 0.5);
await rp.waitForTimeout(700);
await rp.mouse.click(r.x + r.w * 0.72, r.y + r.h * 0.78);   // close it
await rp.waitForTimeout(900);
await recCtx.close();

// 2) Measure what the effect costs while the pointer is moving.
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.addCookies([
  { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
  { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
]);
const p = await ctx.newPage();
await p.goto(`${base}/en/pos`, { waitUntil: "load" });
await p.waitForSelector("[data-pos-hero]", { timeout: 20000 });
await p.waitForTimeout(1600);
await p.evaluate(() => {
  window.__frames = [];
  let last = performance.now();
  const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__frames.length < 2000) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const box = await p.$eval("[data-pos-hero]", (e) => { const x = e.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height }; });
for (let i = 0; i <= 120; i++) {
  const t = i / 120;
  await p.mouse.move(box.x + box.w * (0.05 + 0.9 * t), box.y + box.h * (0.25 + 0.5 * Math.sin(t * Math.PI * 3)));
  await p.waitForTimeout(16);
}
const frames = await p.evaluate(() => window.__frames.slice(5));
const sorted = [...frames].sort((a, b) => a - b);
out.frames = {
  sampled: frames.length,
  avgMs: Math.round((frames.reduce((a, b) => a + b, 0) / frames.length) * 10) / 10,
  p95Ms: Math.round(sorted[Math.floor(sorted.length * 0.95)] * 10) / 10,
  worstMs: Math.round(sorted[sorted.length - 1] * 10) / 10,
  over32ms: frames.filter((f) => f > 32).length,
};
out.hero = await p.$eval("[data-pos-hero]", (e) => { const x = e.getBoundingClientRect(); return { h: Math.round(x.height), w: Math.round(x.width) }; });
out.scrollW = await p.evaluate(() => document.documentElement.scrollWidth);
console.log(JSON.stringify(out, null, 1));
await b.close();
