import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const base = process.env.BASE ?? "http://localhost:3100";
const host = new URL(base).hostname;
const secure = host !== "localhost";
// A shift opened at 01:08 Cairo, held on the device exactly as the app holds it after an
// offline open. Nothing is written to the database.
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
const b = await chromium.launch();
const out = {};
for (const theme of ["light", "dark"]) {
  for (const [locale, w, h] of [["ar", 360, 800], ["ar", 390, 844], ["en", 390, 844], ["ar", 412, 915], ["en", 412, 915]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: theme });
    await ctx.addCookies([
      { name: "pharma_session", value: token, domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
      { name: "pharma_branch", value: "dd7bab47-779d-4575-9c58-cf0ddd4d1946", domain: host, path: "/", httpOnly: true, secure, sameSite: "Lax" },
    ]);
    await ctx.addInitScript((t) => { try { localStorage.setItem("pharma-theme", t); } catch {} }, theme);
    await ctx.addInitScript(seed);
    const p = await ctx.newPage();
    await p.goto(`${base}/${locale}/pos`, { waitUntil: "load" });
    await p.waitForSelector("[data-pos-hero]", { timeout: 20000 });
    await p.waitForTimeout(1500);
    const tag = `${theme}-${locale}-${w}`;
    out[tag] = await p.evaluate(() => {
      const hero = document.querySelector("[data-pos-hero]");
      const t = document.querySelector(".pos-hero-title").getBoundingClientRect();
      const s = document.querySelector(".pos-hero-status");
      const sr = s.getBoundingClientRect();
      return {
        heroH: Math.round(hero.getBoundingClientRect().height),
        sameRow: Math.abs(t.top - sr.top) < 12 && Math.abs(t.bottom - sr.bottom) < 14,
        titleW: Math.round(t.width), statusW: Math.round(sr.width),
        statusText: s.textContent.trim(),
        clipped: s.scrollWidth > s.clientWidth + 1,
        rowGap: Math.round(document.querySelector(".pos-rail").getBoundingClientRect().top - document.querySelector(".pos-hero-head").getBoundingClientRect().bottom),
        ruleH: getComputedStyle(hero, "::before").height,
        ruleInset: getComputedStyle(hero, "::before").insetInlineStart,
        accents: document.querySelectorAll(".pos-rail-ico").length,
        fontSize: getComputedStyle(s).fontSize,
        scrollW: document.documentElement.scrollWidth,
      };
    });
    await p.screenshot({ path: `/downloads/shots/S-${tag}.png` });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 0));
await b.close();
