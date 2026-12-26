import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:360,height:844},storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:60000}); await p.waitForTimeout(1000);
console.log(await p.evaluate(()=>document.querySelector('[data-testid=pos-category-select]').outerHTML));
await b.close();
