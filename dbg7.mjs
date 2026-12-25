import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token","utf8").trim();
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
await ctx.addCookies([
 {name:"pharma_session",value:token,domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"},
 {name:"pharma_branch",value:"dd7bab47-779d-4575-9c58-cf0ddd4d1946",domain:"localhost",path:"/",httpOnly:true,secure:false,sameSite:"Lax"}]);
await ctx.addInitScript(() => new Promise((res) => {
  const req = indexedDB.open("pharma-offline",1);
  req.onupgradeneeded = () => { const d=req.result;
    if(!d.objectStoreNames.contains("catalog")) d.createObjectStore("catalog");
    if(!d.objectStoreNames.contains("outbox")) d.createObjectStore("outbox",{keyPath:"client_id"});
    if(!d.objectStoreNames.contains("returns")) d.createObjectStore("returns",{keyPath:"client_id"});
    if(!d.objectStoreNames.contains("meta")) d.createObjectStore("meta"); };
  req.onsuccess = () => { const tx=req.result.transaction("meta","readwrite");
    tx.objectStore("meta").put({id:"local-shift",opened_at:"2026-12-25T23:08:00.000Z",opening_cash:0},"shift");
    tx.oncomplete=()=>res(true); };
}));
const p = await ctx.newPage();
await p.goto("http://localhost:3100/ar/pos",{waitUntil:"load"});
await p.waitForSelector("[data-pos-hero]"); await p.waitForTimeout(1500);
console.log(JSON.stringify(await p.evaluate(() => {
  const h = document.querySelector(".pos-hero-head"), t = document.querySelector(".pos-hero-title"), s = document.querySelector(".pos-hero-status");
  const r = (e) => { const b = e.getBoundingClientRect(); return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), h: +b.height.toFixed(1) }; };
  return { head: r(h), title: r(t), status: r(s),
    align: getComputedStyle(h).alignItems, titleLH: getComputedStyle(t).lineHeight, statusLH: getComputedStyle(s).lineHeight,
    statusAlignSelf: getComputedStyle(s).alignSelf, statusDisplay: getComputedStyle(s).display };
}), null, 1));
await b.close();
