import { chromium } from 'playwright';
import fs from 'fs';
const B='https://pharma-phi-three.vercel.app';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,
  storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto(B+'/ar/today',{waitUntil:'networkidle',timeout:60000});
await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
await p.waitForTimeout(900);
for (const s of await p.$$('section')) {
  const t=await s.$eval('h2',e=>e.textContent).catch(()=>'');
  if (t && t.includes('بالساعة')) { await s.screenshot({path:'/downloads/shots/V2-hours.png'}); console.log('shot hours'); }
}
await b.close();
