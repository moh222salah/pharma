import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage(); await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(900);
console.log(JSON.stringify(await p.evaluate(()=>{
  const card=document.querySelector('[data-testid="catalogue-card-PH-000417"]');
  const els=[...card.querySelectorAll('*')].filter(e=>e.children.length===0 && /التفاصيل|بدائل/.test(e.textContent||''));
  return els.map(e=>({tag:e.tagName,cls:e.className,text:e.textContent,html:e.outerHTML.slice(0,220),cw:e.clientWidth,sw:e.scrollWidth}));
}),null,1));
await b.close();
