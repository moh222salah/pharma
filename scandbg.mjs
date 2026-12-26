import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,
  storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage(); const msgs=[];
p.on('console',m=>msgs.push(m.type()+': '+m.text().slice(0,200)));
p.on('pageerror',e=>msgs.push('pageerror: '+e.message.slice(0,200)));
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
await p.waitForTimeout(1000);
console.log('glyph count', await p.locator('[data-testid="pos-scan-open"]').count());
await p.locator('[data-testid="pos-scan-open"]').click({force:true}).catch(e=>console.log('clickerr',e.message.slice(0,80)));
await p.waitForTimeout(1500);
console.log('sheet', await p.locator('[data-testid="scan-sheet"]').count());
console.log('msgs', msgs.slice(0,6));
await c.close(); await b.close();
