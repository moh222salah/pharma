import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const [theme,w] of [['light',1440],['light',390]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:1000},deviceScaleFactor:2,
    storageState:{cookies:[
      {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
      {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(900);
  const before=await p.evaluate(()=>({points:document.querySelectorAll('.trend-line').length, title:[...document.querySelectorAll('h2')].map(h=>h.innerText).find(x=>x.includes('آخر'))}));
  await p.click('[data-testid="range-30"]');
  await p.waitForTimeout(1600);
  const after=await p.evaluate(()=>({url:location.search, title:[...document.querySelectorAll('h2')].map(h=>h.innerText).find(x=>x.includes('آخر')),
    labels:[...document.querySelectorAll('.trend-line')].length, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
  console.log(theme,w,JSON.stringify({before,after}),'errs',errs.length);
  await p.evaluate(()=>{const el=[...document.querySelectorAll('section')].find(s=>s.innerText.includes('حسب التصنيف'));if(el) el.scrollIntoView({block:'start'});});
  await p.waitForTimeout(600);
  await p.screenshot({path:`/downloads/shots/RANGE-30-${w}.png`});
  await c.close();
}
await b.close();
