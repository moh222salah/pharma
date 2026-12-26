import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const [theme,w] of [['light',1440],['dark',1440]]) {
  const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}}, theme);
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/stock',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}window.scrollTo(0,0);});
  await p.waitForTimeout(1500);
  const opac=await p.evaluate(()=>{const rows=[...document.querySelectorAll('table tbody tr')].slice(0,10);return rows.map(r=>Number(getComputedStyle(r).opacity));});
  console.log(theme,'row opacities',JSON.stringify(opac));
  await p.screenshot({path:`/downloads/shots/ST2-${theme}-1440.png`,fullPage:true});
  await c.close();
}
await b.close();
