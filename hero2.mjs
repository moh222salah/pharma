import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const [w,h,label] of [[390,844,'390'],[1440,1000,'1440']]){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,
    storageState:{cookies:[
      {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
      {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(1500);
  const m=await p.evaluate(()=>{
    const hero=document.querySelector('.phx'); const r=hero.getBoundingClientRect();
    const firstCard=document.querySelector('[data-testid="pos-shelf-head"]');
    const marks=[...document.querySelectorAll('.phx-m')].filter(e=>getComputedStyle(e).display!=='none');
    const title=document.querySelector('.phx-title')?.getBoundingClientRect();
    const status=document.querySelector('.phx-status')?.getBoundingClientRect();
    const overlaps=marks.filter(e=>{const q=e.getBoundingClientRect();
      const hit=(a,b)=>a&&b&&!(a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom);
      return hit(q,title)||hit(q,status);}).length;
    return {heroH:Math.round(r.height), marks:marks.length, overlaps,
      shelfHeadTop: firstCard?Math.round(firstCard.getBoundingClientRect().top):null,
      sub44:[...document.querySelectorAll('header.app-header-x button, header.app-header-x a, header.app-header-x input, .phx button, .phx input')]
        .filter(e=>{const q=e.getBoundingClientRect();return q.width>0&&q.height>0&&(q.height<44||q.width<44);}).length,
      overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(label, JSON.stringify(m), 'errs', errs.length);
  await p.screenshot({path:`/downloads/shots/HERO2-${label}.png`});
  await p.screenshot({path:`/downloads/shots/HERO2-hero-${label}.png`, clip:{x:0,y:label==='390'?56:56,width:w,height:label==='390'?190:230}});
  await c.close();
}
await b.close();
