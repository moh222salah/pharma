import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:360,height:844},deviceScaleFactor:4,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(2000);
await p.locator('[data-testid=pos-category-select]').screenshot({path:'/downloads/shots/CHIP-A.png',animations:'disabled'});
console.log(JSON.stringify(await p.evaluate(()=>{
  const btn=document.querySelector('[data-testid=pos-category-select]');
  const span=btn.querySelector('span');
  const out={};
  for (const [k,el] of Object.entries({span, ico:btn.querySelector('.pos-rail-ico')})) {
    for (const pe of ['::before','::after']) {
      const cs=getComputedStyle(el,pe);
      out[k+pe]={content:cs.content,bg:cs.backgroundColor,bgi:cs.backgroundImage,h:cs.height,w:cs.width,pos:cs.position,top:cs.top};
    }
  }
  const bcs=getComputedStyle(btn);
  out.btnOverflow=bcs.overflow; out.btnAlign=bcs.alignItems; out.btnDisplay=bcs.display;
  return out;
}),null,1));
await b.close();
