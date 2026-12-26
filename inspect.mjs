import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,
  storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/today',{waitUntil:'networkidle',timeout:60000});
await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
await p.waitForTimeout(900);
const boxes=await p.evaluate(()=>{
  const row=document.querySelectorAll('div.xl\\:grid-cols-4 > section');
  const out=[...row].map(s=>{const r=s.getBoundingClientRect();return {t:s.querySelector('h2')?.textContent?.trim(),y:Math.round(r.y),h:Math.round(r.height),x:Math.round(r.x),w:Math.round(r.width)};});
  const tk=document.querySelector('[data-needs-ticker]')||document.querySelector('[data-needs-calm]');
  const tr=tk?.getBoundingClientRect();
  return {cards:out, ticker: tr?{x:Math.round(tr.x),w:Math.round(tr.width),right:Math.round(tr.right)}:null, page:document.documentElement.clientWidth};
});
console.log(JSON.stringify(boxes,null,1));
const secs = await p.$$('div.xl\\:grid-cols-4 > section');
let i=0;
for (const s of secs) { await s.screenshot({path:`/downloads/shots/CARD-${i}.png`}); i++; }
const hours = await p.$('div.md\\:grid-cols-2 >> nth=0');
const hrs = await p.$$('section');
// the hours card: the one whose h2 is the sales-by-hour title
for (const s of hrs) {
  const txt = await s.$eval('h2', e=>e.textContent).catch(()=>null);
  if (txt && txt.includes('بالساعة')) { await s.screenshot({path:'/downloads/shots/CARD-hours.png'}); break; }
}
await b.close();
