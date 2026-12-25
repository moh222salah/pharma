import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const b = await chromium.launch();
for (const W of [360, 390, 412]) {
  const ctx = await b.newContext({ viewport:{width:W,height:760}, deviceScaleFactor:2 });
  await ctx.addCookies([
   {name:"pharma_session",value:token,domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"},
   {name:"pharma_branch",value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946",domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos",{waitUntil:"load"});
  await p.waitForSelector("[data-pos-hero]");
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `/downloads/shots/D-${W}.png` });
  const out = await p.evaluate(() => {
    const hero = document.querySelector("[data-pos-hero]");
    const hr = hero.getBoundingClientRect();
    const hcs = getComputedStyle(hero);
    const overlaps = [];
    for (const el of document.querySelectorAll("body *")) {
      if (hero.contains(el) || el.contains(hero)) continue;
      const r = el.getBoundingClientRect();
      if (r.height === 0 || r.width === 0) continue;
      const ov = Math.min(r.bottom, hr.bottom) - Math.max(r.top, hr.top);
      if (ov > 2 && r.top < hr.bottom && r.bottom > hr.top) {
        const cs = getComputedStyle(el);
        overlaps.push({ tag: el.tagName, cls: (el.className||"").toString().slice(0,70), top: Math.round(r.top), bottom: Math.round(r.bottom), ov: Math.round(ov), z: cs.zIndex, pos: cs.position, bg: cs.backgroundColor, mt: cs.marginTop });
      }
    }
    return { hero: { top: Math.round(hr.top), bottom: Math.round(hr.bottom), pos: hcs.position, z: hcs.zIndex, mb: hcs.marginBottom }, overlaps: overlaps.slice(0, 14) };
  });
  console.log(W, JSON.stringify(out, null, 1));
  await ctx.close();
}
await b.close();
