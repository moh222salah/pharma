import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const path of ['/ar/products','/ar/customers','/ar/reports','/ar/till','/ar/pos']) {
  for (const w of [390,1440]) {
    const c=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:1,
      storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
    const p=await c.newPage();
    const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    const res=await p.goto('http://localhost:3100'+path,{waitUntil:'networkidle',timeout:60000});
    const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    const small=await p.evaluate(()=>[...document.querySelectorAll('a,button,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).map(e=>({t:(e.innerText||'').trim().slice(0,22),w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)})));
    console.log(path,w,'status',res.status(),'overflow',ov,'small',small.length,JSON.stringify(small.slice(0,4)),'errs',errs.length);
    await c.close();
  }
}
await b.close();
