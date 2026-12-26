import { chromium } from 'playwright';
import fs from 'fs';
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
for (const w of [390,717,1440]) {
  const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:1});
  const p=await c.newPage();
  await p.context().addCookies([
    {name:'pharma_session',value:cashier,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2200);
  const r=await p.evaluate(()=>{
    const k=document.querySelector('[data-testid="pos-shift-open"]');
    const info=document.querySelector('.phx-info');
    const kr=k&&k.getBoundingClientRect(); const ir=info&&info.getBoundingClientRect();
    return {key:!!k, keyRect:kr?{l:Math.round(kr.left),r:Math.round(kr.right),t:Math.round(kr.top),b:Math.round(kr.bottom)}:null,
      infoRect:ir?{l:Math.round(ir.left),r:Math.round(ir.right),w:Math.round(ir.width)}:null,
      rowCls:document.querySelector('.phx-statusrow')?.className, shiftline:document.querySelector('.phx-shiftline')?.innerText};
  });
  console.log(w, JSON.stringify(r));
  await c.close();
}
await b.close();
