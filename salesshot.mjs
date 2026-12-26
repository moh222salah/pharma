import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const [theme,w] of [['light',1440],['dark',1440],['light',390],['dark',390]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}}, theme);
  const p=await c.newPage();
  const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/sales',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
  await p.waitForTimeout(700);
  await p.screenshot({path:`/downloads/shots/SALES-${theme}-${w}.png`,fullPage:true});
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  const small=await p.evaluate(()=>[...document.querySelectorAll('a,button')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).length);
  console.log(theme,w,'overflow',ov,'small',small,'errors',errs.length);
  await c.close();
}
await b.close();
