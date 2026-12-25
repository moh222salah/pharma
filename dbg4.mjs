import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:360,height:804}, deviceScaleFactor:3, isMobile:true, hasTouch:true });
await ctx.addCookies([
 {name:"pharma_session",value:token,domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"},
 {name:"pharma_branch",value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946",domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos",{waitUntil:"load"});
await p.waitForSelector("[data-pos-hero]");
await p.waitForTimeout(1500);
const probe = async (label) => {
  const out = await p.evaluate(() => {
    const hero = document.querySelector("[data-pos-hero]");
    const hr = hero.getBoundingClientRect();
    const hits = [];
    for (const el of document.querySelectorAll("body *")) {
      if (hero.contains(el) || el.contains(hero)) continue;
      const r = el.getBoundingClientRect();
      if (r.height === 0 || r.width === 0) continue;
      const ov = Math.min(r.bottom, hr.bottom) - Math.max(r.top, hr.top);
      if (ov > 1) hits.push({ cls: (el.className||"").toString().slice(0,50), top: Math.round(r.top), ov: Math.round(ov), w: Math.round(r.width), pos: getComputedStyle(el).position, z: getComputedStyle(el).zIndex });
    }
    return { heroBottom: Math.round(hr.bottom), hits: hits.slice(0,8) };
  });
  console.log(label, JSON.stringify(out));
};
await probe("loaded");
await p.screenshot({ path: "/downloads/shots/D-360-load.png" });
await p.evaluate(() => window.scrollTo(0, 400)); await p.waitForTimeout(500); await probe("scrolled400");
await p.screenshot({ path: "/downloads/shots/D-360-scrolled.png" });
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(700); await probe("back0");
await p.screenshot({ path: "/downloads/shots/D-360-back0.png" });
await p.click('[data-testid="pos-category-select"]'); await p.waitForTimeout(500); await probe("menuopen");
await p.screenshot({ path: "/downloads/shots/D-360-menu.png" });
await b.close();
