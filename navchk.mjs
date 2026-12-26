import { chromium } from 'playwright';
import fs from 'fs';
const pharm=fs.readFileSync('/tmp/tok-qa-pharm','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['pharmacist',pharm],['cashier',cashier]]) {
  const c=await b.newContext({viewport:{width:1440,height:900},storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(600);
  const link=await p.locator('a[href$="/controlled"]').count();
  console.log(who,'nav link to register:', link);
  await c.close();
}
await b.close();
