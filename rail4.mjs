import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:360,height:844},storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1000);
console.log(JSON.stringify(await p.evaluate(()=>{
  const btn=document.querySelector('[data-testid=pos-category-select]');
  const span=btn.querySelector('span');
  const cs=getComputedStyle(span), bs=getComputedStyle(btn);
  const r=btn.getBoundingClientRect();
  const hits=[...document.elementsFromPoint(r.left+10, r.top+5)].map(e=>e.tagName+'.'+(e.className||'').toString().slice(0,40));
  return {span:{tdl:cs.textDecorationLine,tdc:cs.textDecorationColor,tdt:cs.textDecorationThickness,tdo:cs.textUnderlineOffset,bg:cs.backgroundImage,bgi:cs.backgroundColor,box:cs.boxShadow,dir:cs.direction,unicode:cs.unicodeBidi},
          btn:{bg:bs.backgroundImage,box:bs.boxShadow},
          hits, r:{t:r.top,l:r.left}};
}),null,1));
await b.close();
