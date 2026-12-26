import { chromium } from 'playwright';
import fs from 'fs';
const B='https://pharma-phi-three.vercel.app';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto(B+'/ar/pos',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(1500);
const small=await p.evaluate(()=>[...document.querySelectorAll('a,button,summary,[role=button]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).map(e=>{
  const r=e.getBoundingClientRect(), cs=getComputedStyle(e);
  return {tag:e.tagName,testid:e.getAttribute('data-testid'),cls:(e.className||'').toString().slice(0,120),t:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,26),w:Math.round(r.width),h:Math.round(r.height),minH:cs.minHeight,pad:cs.padding,h:cs.height,lh:cs.lineHeight,fs:cs.fontSize,bs:cs.boxSizing};
}));
console.log(JSON.stringify(small,null,1));
await b.close();
