import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const B='http://localhost:3100';
const b=await chromium.launch();
const small=async(p)=>p.evaluate(()=>[...document.querySelectorAll('a,button,summary,[role=button]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).map(e=>({id:e.getAttribute('data-testid'),t:(e.innerText||'').trim().slice(0,20),w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)})));
const ov=async(p)=>p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
for (const w of [360,390,1440]) {
  const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto(B+'/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1200);
  console.log('POS',w,'overflow',await ov(p),'small',JSON.stringify(await small(p)),'errs',errs.length);
  await c.close();
}
for (const [theme,w] of [['light',390],['light',1440],['dark',1440]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto(B+'/ar/stock',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,90));}window.scrollTo(0,0);});
  await p.waitForTimeout(1200);
  const cards=await p.evaluate(()=>[...document.querySelectorAll('article.metric-card')].map(a=>({title:a.querySelector('h3')?.innerText,value:(a.querySelector('div.mt-2')?.innerText||'').trim(),metrics:[...a.querySelectorAll('dd')].map(d=>d.innerText)})));
  console.log('STOCK',theme,w,'overflow',await ov(p),'small',JSON.stringify(await small(p)),'errs',errs.length);
  console.log(JSON.stringify(cards));
  const grid=p.locator('div.grid.gap-3.sm\\:grid-cols-3').first();
  await grid.screenshot({path:`/downloads/shots/BR-${theme}-${w}.png`});
  await p.screenshot({path:`/downloads/shots/ST4-${theme}-${w}.png`,fullPage:true});
  await c.close();
}
await b.close();
