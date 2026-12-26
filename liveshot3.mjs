import { chromium } from 'playwright';
import fs from 'fs';
const B='https://pharma-phi-three.vercel.app';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const [theme,w] of [['light',390],['dark',390],['light',1440],['dark',1440]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}}, theme);
  const p=await c.newPage();
  await p.goto(B+'/ar/today',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
  await p.waitForTimeout(1000);
  await p.screenshot({path:`/downloads/shots/R11-${theme}-${w}.png`,fullPage:true});
  await c.close();
}
await b.close(); console.log('ok');
