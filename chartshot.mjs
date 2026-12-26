import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const [theme,w,h] of [['light',1440,1000],['dark',1440,1000],['light',390,844],['dark',390,844]]) {
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,
    storageState:{cookies:[
      {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
      {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'networkidle',timeout:90000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}window.scrollTo(0,0);});
  await p.waitForTimeout(1600);
  const m=await p.evaluate(()=>({
    overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    donutArcs:document.querySelectorAll('.donut-arc').length,
    bars:document.querySelectorAll('.chart-bar').length,
    lines:document.querySelectorAll('.trend-line').length,
  }));
  console.log(theme,w,JSON.stringify(m),'errs',errs.length,errs.slice(0,2));
  await p.evaluate(()=>{const el=[...document.querySelectorAll('section')].find(s=>s.innerText.includes('المبيعات حسب التصنيف'));if(el) el.scrollIntoView({block:'start'});});
  await p.waitForTimeout(800);
  await p.screenshot({path:`/downloads/shots/CHART-${theme}-${w}.png`});
  await c.close();
}
await b.close();
