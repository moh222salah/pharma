import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const tag=process.argv[2]||'x';
const b=await chromium.launch();
for (const [theme,w] of [['light',390],['light',1440],['dark',1440]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:1000},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{
    const r=(el)=>el?el.getBoundingClientRect():null;
    const hero=document.querySelector('.phx');
    const hdr=document.querySelector('header.app-header-x');
    const out={};
    out.overflow=document.documentElement.scrollWidth-document.documentElement.clientWidth;
    const hr=r(hero); out.hero=hr?{x:Math.round(hr.x),w:Math.round(hr.width),vw:document.documentElement.clientWidth}:null;
    const hd=r(hdr); out.header=hd?{x:Math.round(hd.x),w:Math.round(hd.width)}:null;
    const sr=document.querySelector('.phx-search'); const srect=r(sr);
    out.search=srect?{x:Math.round(srect.x),w:Math.round(srect.width),pct:hr?Math.round(srect.width/hr.width*100):null}:null;
    out.targets=[...document.querySelectorAll('header.app-header-x button, header.app-header-x a, header.app-header-x input, .phx button, .phx input')]
      .filter(e=>{const q=e.getBoundingClientRect();return q.width>0&&q.height>0;})
      .map(e=>({id:e.getAttribute('data-testid')||e.className.split(' ')[0]||e.tagName, w:Math.round(e.getBoundingClientRect().width), h:Math.round(e.getBoundingClientRect().height)}))
      .filter(t=>t.w<44||t.h<44);
    out.heroText=(document.querySelector('.phx-title')?.textContent||'').trim()+' | '+(document.querySelector('.phx-status')?.textContent||'').replace(/\s+/g,' ').trim();
    out.bells=document.querySelectorAll('[data-testid="header-bell"], [aria-label*="إشعار"], [aria-label*="notif"]').length;
    return out;
  });
  console.log(tag,theme,w,JSON.stringify(m),'errs',errs.length);
  await p.screenshot({path:`/downloads/shots/HD-${tag}-${theme}-${w}.png`});
  if(w===390){ await p.screenshot({path:`/downloads/shots/HD-${tag}-header-390.png`, clip:{x:0,y:0,width:390,height:120}}); }
  await c.close();
}
await b.close();
