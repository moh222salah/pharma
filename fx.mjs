import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[
    {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
await p.waitForTimeout(600);
const m=await p.evaluate(()=>{
  const hero=document.querySelector('.phx'), r=hero.getBoundingClientRect();
  const sr=document.querySelector('.phx-search').getBoundingClientRect();
  const scan=document.querySelector('.phx-scan').getBoundingClientRect();
  const marks=[...document.querySelectorAll('.phx-m')].filter(e=>getComputedStyle(e).display!=='none').map(e=>{const q=e.getBoundingClientRect();return {x:Math.round(q.x),w:Math.round(q.width)};});
  const hdr=document.querySelectorAll('header.app-header-x');
  return {overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    heroW:Math.round(r.width), searchW:Math.round(sr.width), searchPct:Math.round(sr.width/r.width*100),
    scan:{w:Math.round(scan.width),h:Math.round(scan.height)}, marks,
    sub44:[...document.querySelectorAll('header.app-header-x button, header.app-header-x a, header.app-header-x input, .phx button, .phx input')]
      .filter(e=>{const q=e.getBoundingClientRect();return q.width>0&&q.height>0&&(q.height<44||q.width<44);})
      .map(e=>e.getAttribute('data-testid')||e.className.split(' ')[0])};
});
// catch the placeholder mid-animation: sample it a few times
const samples=[];
for (let i=0;i<12;i++){ samples.push(await p.evaluate(()=>document.querySelector('[data-testid="pos-search"]')?.placeholder||'')); await p.waitForTimeout(220); }
const partial=samples.filter(s=>s.replace(/[\u2066\u2067\u2068\u2069]/g,'').length>0 && s.length<14);
console.log(JSON.stringify({...m, samples: samples.map(s=>s.replace(/[\u2066-\u2069]/g,'')), partial: partial.length, errs: errs.length}));
// take the frame while the hint is still typing
for (let i=0;i<40;i++){ const ph=await p.evaluate(()=>document.querySelector('[data-testid="pos-search"]')?.placeholder||''); const clean=ph.replace(/[\u2066-\u2069]/g,''); if(clean.length>=4 && clean.length<=11){ break; } await p.waitForTimeout(120); }
await p.screenshot({path:'/downloads/shots/FX-390.png'});
await p.screenshot({path:'/downloads/shots/FX-hero-390.png', clip:{x:0,y:56,width:390,height:230}});
await c.close(); await b.close();
