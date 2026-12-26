import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await p.context().addCookies([
  {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
  {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
await p.waitForTimeout(2400);
// connection popover
const dot=await p.$('[data-testid="connection-dot"]');
if (dot) { await p.evaluate(()=>document.querySelector("[data-testid=\"connection-dot\"]").click()); await p.waitForTimeout(700); }
const pop=await p.evaluate(()=>{const e=document.querySelector('[data-testid="connection-panel"]');if(!e)return null;const b=e.getBoundingClientRect();
  return {l:Math.round(b.left),r:Math.round(b.right),t:Math.round(b.top),b:Math.round(b.bottom),vw:innerWidth,inside:b.left>=0&&b.right<=innerWidth};});
console.log('POPOVER', JSON.stringify(pop));
await p.screenshot({path:'/downloads/shots/FIX-popover-390.png'});
// drawer
const menu=await p.$('[data-testid="header-menu"]');
if (menu) { await p.evaluate(()=>document.querySelector("[data-testid=\"header-menu\"]").click()); await p.waitForTimeout(900); }
const dr=await p.evaluate(()=>{const panel=document.querySelector('.drawer-panel');const badge=document.querySelector('[data-testid="refused-badge"]');const foot=document.querySelector('.drawer-panel .side-foot');
  const pr=panel&&panel.getBoundingClientRect(); const br=badge&&badge.getBoundingClientRect(); const fr=foot&&foot.getBoundingClientRect();
  return {panelBottom:pr&&Math.round(pr.bottom), badge:br&&{t:Math.round(br.top),b:Math.round(br.bottom)}, foot:fr&&{t:Math.round(fr.top),b:Math.round(fr.bottom)}, clipped: br&&fr? br.bottom>fr.top : null};});
console.log('DRAWER', JSON.stringify(dr), 'errs', errs.length);
await p.screenshot({path:'/downloads/shots/FIX-drawer-390.png'});
await b.close();
