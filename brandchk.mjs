import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[
    {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}
  ],origins:[]}});
const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
await p.waitForTimeout(1000);
const hdr=await p.evaluate(()=>{
  const h=document.querySelector('header.app-header-x');
  return {text:h.innerText.replace(/\n/g,' | '), brand:h.querySelector('[data-testid="header-brand"]')?.innerText.trim(),
    branchCodeShown:!!h.querySelector('.brand-branch'),
    overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    small:[...h.querySelectorAll('button,a,input')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).length};
});
await p.locator('[data-testid="header-brand"]').first().click({force:true}).catch(()=>{});
await p.waitForTimeout(500);
const dialogs=await p.evaluate(()=>document.querySelectorAll('[role="dialog"]').length);
console.log(JSON.stringify({...hdr,dialogsAfterBrandTap:dialogs,errs:errs.length}));
await p.screenshot({path:'/downloads/shots/HDR-final-390.png'});
await p.screenshot({path:'/downloads/shots/HDR-final-header-390.png',clip:{x:0,y:0,width:390,height:120}});
await c.close(); await b.close();
