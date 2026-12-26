import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const p=await c.newPage();
await p.context().addCookies([
  {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
  {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(2500);
const m=await p.evaluate(()=>{
  const res=[];
  document.querySelectorAll('input').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width>0) res.push({test:e.getAttribute('data-testid'),w:Math.round(r.width),h:Math.round(r.height),ph:e.placeholder,t:Math.round(r.top)});});
  const hs=[...document.querySelectorAll('header')].map(h=>{const r=h.getBoundingClientRect();return {cls:h.className.slice(0,60),w:Math.round(r.width),h:Math.round(r.height),t:Math.round(r.top)};});
  return {inputs:res, headers:hs};
});
console.log(JSON.stringify(m,null,1).slice(0,1200));
await b.close();
