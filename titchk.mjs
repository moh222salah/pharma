import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
await p.waitForTimeout(1200);
const m=await p.evaluate(()=>{
  const t=document.querySelector('.phx-title'), tile=document.querySelector('.phx-tile');
  const a=t.getBoundingClientRect(), b=tile.getBoundingClientRect();
  const hit=!(a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom);
  // measure the actual painted text width vs the title box
  const range=document.createRange(); range.selectNodeContents(t); const tr=range.getBoundingClientRect();
  return {title:{x:Math.round(a.x),w:Math.round(a.width)}, text:{x:Math.round(tr.x),w:Math.round(tr.width)}, tile:{x:Math.round(b.x),w:Math.round(b.width)},
    intersect:hit, gap:Math.round(Math.abs((tr.x) - (b.x+b.width)))};
});
console.log(JSON.stringify(m));
await c.close(); await b.close();
