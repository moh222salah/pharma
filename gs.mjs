import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const w of [390,1440]) {
  const c=await b.newContext({viewport:{width:w,height:900},storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/stock',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(800);
  const s=await p.evaluate(()=>[...document.querySelectorAll('input')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.height<44;}).map(e=>({id:e.getAttribute('data-testid'),h:Math.round(e.getBoundingClientRect().height)})));
  console.log('INPUTS<44',w,JSON.stringify(s));
  await c.close();
}
await b.close();
