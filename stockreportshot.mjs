import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const store=fs.readFileSync('/tmp/tok-qa-store','utf8').trim();
const b=await chromium.launch();
for (const [who,token,paths] of [['owner',owner,['/ar/reports/stock','/ar/reports']],['storekeeper',store,['/ar/reports/stock','/ar/reports']]]) {
  for (const path of paths) {
    const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
    const p=await c.newPage();
    await p.goto('http://localhost:3100'+path,{waitUntil:'networkidle',timeout:60000});
    await p.waitForTimeout(600);
    console.log(who, path, '→', new URL(p.url()).pathname);
    if (path==='/ar/reports/stock' && who==='storekeeper') {
      const stats=await p.evaluate(()=>[...document.querySelectorAll('.metric-card, [class*=stat]')].map(e=>e.innerText.replace(/\n/g,' ')).slice(0,4));
      console.log('  stats', JSON.stringify(stats).slice(0,300));
      await p.screenshot({path:'/downloads/shots/SR-1440.png',fullPage:true});
    }
    await c.close();
  }
}
await b.close();
