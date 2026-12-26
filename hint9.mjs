import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage(); await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
const probe=async(tag)=>{
  const d=await p.evaluate(()=>{
    const h=document.querySelector('[data-testid="pos-hint"]');
    const base=document.querySelector('.phx-hint-base'), sheen=document.querySelector('.phx-hint-sheen');
    const f=document.querySelector('.phx-search');
    const hb=h.getBoundingClientRect(), fb=f.getBoundingClientRect();
    return {text:base.textContent, hintVisible: !!h && hb.width>0, clipped: h.scrollWidth>h.clientWidth+1,
      baseColor:getComputedStyle(base).color, sheenOpacity:getComputedStyle(sheen).opacity,
      sheenBg:getComputedStyle(sheen).backgroundImage.slice(0,30),
      hintInsideField: hb.left>=fb.left-1 && hb.right<=fb.right+1 && hb.top>=fb.top-1 && hb.bottom<=fb.bottom+1,
      fieldOverflow:getComputedStyle(f).overflow};
  });
  console.log(tag, JSON.stringify(d));
};
await p.screenshot({path:'/downloads/shots/HINT9-static-390.png',clip:{x:0,y:0,width:390,height:460}});
await probe('static');
// mid-sheen: capture twice during the loop
await p.waitForTimeout(1500);
await p.screenshot({path:'/downloads/shots/HINT9-mid-390.png',clip:{x:0,y:0,width:390,height:460}});
await probe('mid');
await p.waitForTimeout(1600);
await p.screenshot({path:'/downloads/shots/HINT9-mid2-390.png',clip:{x:0,y:0,width:390,height:460}});
await probe('mid2');
await p.focus('[data-testid="pos-search"]'); await p.type('[data-testid="pos-search"]','Augmentin 1g',{delay:30}); await p.waitForTimeout(300);
await p.screenshot({path:'/downloads/shots/HINT9-typed-390.png',clip:{x:0,y:0,width:390,height:460}});
console.log('typed', JSON.stringify(await p.evaluate(()=>({dir:getComputedStyle(document.querySelector('[data-testid="pos-search"]')).direction, value:document.querySelector('[data-testid="pos-search"]').value, hint:!!document.querySelector('[data-testid="pos-hint"]')}))));
await b.close();
