import { chromium } from 'playwright';
import fs from 'fs';
const pharm=fs.readFileSync('/tmp/tok-qa-pharm','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const b=await chromium.launch();
for (const [who,token] of [['pharmacist',pharm],['cashier',cashier]]) {
  const c=await b.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','light');}catch(e){}});
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/controlled',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(800);
  console.log(who,'url', p.url());
  const rows=await p.locator('[data-table=controlled] tbody tr').count();
  console.log(who,'register rows', rows);
  await p.screenshot({path:`/downloads/shots/CTRL-${who}.png`});
  await c.close();
}
await b.close();
