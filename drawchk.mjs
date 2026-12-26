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
await p.waitForTimeout(800);
await p.locator('[data-testid="header-menu"]').click();
await p.waitForTimeout(800);
const m=await p.evaluate(()=>{
  const d=document.querySelector('.drawer-panel');
  const r=d.getBoundingClientRect();
  const rows=[...d.querySelectorAll('.nav-link')];
  const vis=rows.filter(e=>{const q=e.getBoundingClientRect();return q.top>=0&&q.bottom<=844;});
  const small=rows.filter(e=>{const q=e.getBoundingClientRect();return q.height<44;}).length;
  return {drawerW:Math.round(r.width), pct:Math.round(r.width/390*100), rows:rows.length, rowsFullyVisible:vis.length,
    sub44:small, overflowX:d.scrollWidth-d.clientWidth,
    brand:document.querySelector('[data-testid="drawer-branch"]')?.innerText, errs:0};
});
console.log(JSON.stringify({...m,errs:errs.length}));
await p.screenshot({path:'/downloads/shots/DRAWER-390.png'});
await c.close(); await b.close();
