import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const b = await chromium.launch();
for (const W of [320, 344, 360, 375, 390, 393, 412, 430]) {
  const ctx = await b.newContext({ viewport:{width:W,height:800}, deviceScaleFactor:2 });
  await ctx.addCookies([
   {name:"pharma_session",value:token,domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"},
   {name:"pharma_branch",value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946",domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos",{waitUntil:"load"});
  await p.waitForSelector("[data-pos-hero]"); await p.waitForTimeout(900);
  const r = await p.evaluate(() => {
    const hero = document.querySelector("[data-pos-hero]");
    const rail = document.querySelector(".pos-rail");
    const hr = hero.getBoundingClientRect(), rr = rail.getBoundingClientRect();
    const grid = document.querySelector(".stagger") || document.querySelector("[data-pos-hero]").nextElementSibling;
    const gr = grid.getBoundingClientRect();
    return { heroH: Math.round(hr.height), client: hero.clientHeight, scroll: hero.scrollHeight,
      railBottomVsHero: Math.round(rr.bottom - hr.bottom), gridTopVsHero: Math.round(gr.top - hr.bottom),
      railW: Math.round(rr.width), toolsW: Math.round(document.querySelector(".pos-rail-tools").getBoundingClientRect().width),
      searchW: Math.round(document.querySelector(".pos-rail-search").getBoundingClientRect().width),
      scrollW: document.documentElement.scrollWidth };
  });
  console.log(W, JSON.stringify(r));
  await ctx.close();
}
await b.close();
