import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const b = await chromium.launch();
const res = {};
for (const W of [360, 390, 412]) {
  const ctx = await b.newContext({ viewport:{width:W,height:804}, deviceScaleFactor:3, isMobile:true, hasTouch:true });
  await ctx.addCookies([
   {name:"pharma_session",value:token,domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"},
   {name:"pharma_branch",value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946",domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos",{waitUntil:"load"});
  await p.waitForSelector("[data-pos-hero]"); await p.waitForTimeout(1200);
  const check = async () => p.evaluate(() => {
    const hero = document.querySelector("[data-pos-hero]");
    const r = hero.getBoundingClientRect();
    const bad = [];
    for (let i = 1; i <= 20; i++) {
      const x = r.left + (r.width * i) / 21;
      for (const y of [r.top + 2, r.bottom - 2, (r.top + r.bottom) / 2]) {
        const el = document.elementFromPoint(x, y);
        if (el && !hero.contains(el)) bad.push({ x: Math.round(x), y: Math.round(y), cls: (el.className||"").toString().slice(0,40) });
      }
    }
    const rail = document.querySelector(".pos-rail").getBoundingClientRect();
    const s = document.querySelector(".pos-rail-search").getBoundingClientRect();
    const tools = [...document.querySelectorAll(".pos-rail-tools > div > button")].map(e => { const b = e.getBoundingClientRect(); return { w: Math.round(b.width), txt: (e.textContent||"").trim().slice(0,20), clipped: e.scrollWidth > e.clientWidth + 1 }; });
    return { bad: bad.slice(0,5), heroH: Math.round(r.height), pos: getComputedStyle(hero).position,
      railW: Math.round(rail.width), searchShare: Math.round(s.width / rail.width * 100), tools,
      scrollW: document.documentElement.scrollWidth };
  });
  const a = await check();
  await p.evaluate(() => window.scrollTo(0, 500)); await p.waitForTimeout(400);
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(600);
  const c = await check();
  res[W] = { atRest: a, afterScroll: c };
  await ctx.close();
}
console.log(JSON.stringify(res, null, 1));
await b.close();
