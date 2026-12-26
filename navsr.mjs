import { chromium } from 'playwright';
import fs from 'fs';
const store=fs.readFileSync('/tmp/tok-qa-store','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['storekeeper',store],['cashier',cashier]]) {
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(600);
  console.log(who,'stock-report nav link:', await p.locator('a[href$="/reports/stock"]').count());
  await c.close();
}
await b.close();
