import { chromium } from 'playwright';
import fs from 'fs';
const B='https://pharma-phi-three.vercel.app';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const small=async(p)=>p.evaluate(()=>[...document.querySelectorAll('a,button,summary,[role=button],input')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).map(e=>({id:e.getAttribute('data-testid'),t:(e.innerText||e.placeholder||'').trim().slice(0,18),w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)})));
for (const [theme,w] of [['light',1440],['dark',1440]]) {
  const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto(B+'/ar/stock',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}window.scrollTo(0,0);});
  await p.waitForTimeout(1500);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  console.log('STOCK-LIVE',theme,w,'overflow',ov,'small',JSON.stringify(await small(p)),'errs',errs.length);
  await p.locator('div.grid.gap-3.sm\\:grid-cols-3').first().screenshot({path:`/downloads/shots/BR2-${theme}-1440.png`});
  await p.screenshot({path:`/downloads/shots/ST5-${theme}-1440.png`,fullPage:true});
  await c.close();
}
for (const w of [360,390]) {
  const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:3,storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1500);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  const dims=await p.evaluate(()=>[...document.querySelectorAll('.pos-hero .pos-rail-tools button, .pos-hero .pos-rail-search input')].map(b=>({id:b.getAttribute('data-testid')||'search',h:Math.round(b.getBoundingClientRect().height)})));
  console.log('POS-LIVE',w,'overflow',ov,'dims',JSON.stringify(dims),'small',JSON.stringify(await small(p)),'errs',errs.length);
  await p.locator('.pos-hero').first().screenshot({path:`/downloads/shots/RL-${w}.png`});
  await c.close();
}
await b.close();
