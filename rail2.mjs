import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:360,height:844},deviceScaleFactor:4,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1200);
const info=await p.evaluate(()=>{
  const btn=document.querySelector('[data-testid=pos-category-select]');
  const inp=document.querySelector('.pos-rail-search input');
  const f=(el)=>{const r=el.getBoundingClientRect(),cs=getComputedStyle(el);return {w:Math.round(r.width),h:Math.round(r.height),lh:cs.lineHeight,fs:cs.fontSize,pad:cs.padding,minH:cs.minHeight,ov:cs.overflow};};
  const before=getComputedStyle(btn,'::before'), after=getComputedStyle(btn,'::after');
  return {btn:f(btn),inp:inp?f(inp):null,before:{content:before.content,h:before.height,w:before.width,bg:before.backgroundColor,pos:before.position,top:before.top},after:{content:after.content,h:after.height,bg:after.backgroundColor,pos:after.position,top:after.top}};
});
console.log(JSON.stringify(info,null,1));
await p.locator('[data-testid=pos-category-select]').screenshot({path:'/downloads/shots/CHIP-360.png'});
await p.locator('.pos-rail-search').screenshot({path:'/downloads/shots/SRCH-360.png'});
await b.close();
