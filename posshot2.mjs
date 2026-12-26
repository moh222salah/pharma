import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
for (const [theme,w] of [['light',1440],['dark',1440],['light',390]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(1500);
  const head=await p.evaluate(()=>document.querySelector('[data-testid=pos-shelf-head]')?.innerText.replace(/\n/g,' | '));
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  const small=await p.evaluate(()=>[...document.querySelectorAll('a,button,summary,input')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).length);
  console.log(theme,w,'head:',head,'overflow',ov,'small',small,'errs',errs.length);
  await p.screenshot({path:`/downloads/shots/POS-${theme}-${w}.png`});
  await c.close();
}
await b.close();
