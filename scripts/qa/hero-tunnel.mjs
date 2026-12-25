import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const BR = "f3159e3b-efca-4fee-9d57-041eb22e2bb7";
const b = await chromium.launch();
const out = {};
const pages = [["shifts", "shifts"], ["sales", "sales"]];
for (const [path, tag] of pages) {
  for (const [locale, w, h] of [["ar", 390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.addCookies([
      { name: "pharma_session", value: token, domain: "nick-elimination-internal-stats.trycloudflare.com", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
      { name: "pharma_branch", value: BR, domain: "nick-elimination-internal-stats.trycloudflare.com", path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
    ]);
    const p = await ctx.newPage();
    await p.addInitScript(() => {
      window.__lcp = 0; window.__cls = 0;
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; })
          .observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
          .observe({ type: "layout-shift", buffered: true });
      } catch {}
    });
    const t0 = Date.now();
    await p.goto(`https://nick-elimination-internal-stats.trycloudflare.com/${locale}/${path}`, { waitUntil: "load" });
    await p.waitForTimeout(1600);
    const key = `${tag}-${locale}-${w}`;
    out[key] = await p.evaluate(() => {
      const hero = document.querySelector("[data-hero]") ?? document.querySelector(".pos-hero-head");
      const r = hero?.getBoundingClientRect();
      const lcp = window.__lcp || performance.getEntriesByType("largest-contentful-paint").pop()?.startTime || null;
      const js = performance.getEntriesByType("resource")
        .filter((e) => e.initiatorType === "script" || /\.js(\?|$)/.test(e.name))
        .reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0);
      return {
        heroH: r ? Math.round(r.height) : null,
        heroW: r ? Math.round(r.width) : null,
        metrics: [...(hero?.querySelectorAll(".hero-metric") ?? [])].map((m) => m.innerText.replace(/\s+/g, " ").trim()),
        title: hero?.querySelector(".hero-title")?.textContent,
        scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
        lcp: lcp ? Math.round(lcp) : null,
        cls: Math.round((window.__cls || 0) * 1000) / 1000,
        firstLoadJsKb: Math.round(js / 1024),
      };
    });
    out[key].loadMs = Date.now() - t0;
    await p.screenshot({ path: `/downloads/shots/H-${tag}-${locale}-${w}.png` });
    await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1));
await b.close();
