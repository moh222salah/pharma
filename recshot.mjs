import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const sale='385e2532-03a6-47a7-be61-bb7baf417288';
const b=await chromium.launch();
async function shot(tag,w=420){
  const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto(`http://localhost:3100/ar/receipt/${sale}`,{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(600);
  const txt=await p.evaluate(()=>document.querySelector('[data-testid=receipt-card]')?.innerText.replace(/\n+/g,' | '));
  console.log(tag,'errs',errs.length,'>>>',txt);
  await p.locator('[data-testid=receipt-card]').screenshot({path:`/downloads/shots/SET-receipt-${tag}.png`});
  await c.close();
}
await shot('on-420',420);
await shot('on-1440',1440);
await b.close();
