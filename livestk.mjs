import { chromium } from 'playwright';
import fs from 'fs';
const B='https://pharma-phi-three.vercel.app';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}}, theme);
  const p=await c.newPage();
  await p.goto(B+'/ar/stock',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}window.scrollTo(0,0);});
  await p.waitForTimeout(1500);
  const op=await p.evaluate(()=>[...document.querySelectorAll('table tbody tr')].slice(0,10).map(r=>Number(getComputedStyle(r).opacity)));
  console.log(theme,'opacities',JSON.stringify(op));
  await p.screenshot({path:`/downloads/shots/ST3-${theme}-1440.png`,fullPage:true});
  await c.close();
}
await b.close(); console.log('ok');
