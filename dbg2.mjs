import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1 });
await ctx.addCookies([
 {name:"pharma_session",value:token,domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"},
 {name:"pharma_branch",value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946",domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}]);
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos",{waitUntil:"load"});
await p.waitForSelector("[data-pos-hero]");
await p.waitForTimeout(800);
const info = await p.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const dump = (el) => { if(!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return { cls: el.className?.toString?.().slice(0,40), x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height),
      display: cs.display, flex: cs.flex, minW: cs.minWidth, pos: cs.position, dir: cs.direction }; };
  const rail = q(".pos-rail");
  return {
    rail: dump(rail),
    search: dump(q(".pos-rail-search")),
    input: dump(q(".pos-rail-search input")),
    tools: dump(q(".pos-rail-tools")),
    kids: [...(q(".pos-rail-tools")?.children||[])].map(dump),
    railKids: [...(rail?.children||[])].map(dump),
  };
});
console.log(JSON.stringify(info,null,1));
await b.close();
