import { chromium } from 'playwright';
import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from 'node:fs';
const owner=readFileSync('/tmp/tok-qa-owner','utf8').trim();
const db=new pg.Client({connectionString:readFileSync("/tmp/pharma-qa-url","utf8").replace("&channel_binding=require","").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const br3=await db.query(`select id, phone from branches where code='BR3'`);
const original=br3.rows[0].phone;
await db.query(`update branches set phone='01000000000' where code='BR3'`);
console.log('QA BR3 phone', original, '-> 01000000000');
const sale='86cde3a9-62fd-4f58-9336-506a655d9bb2';
const b=await chromium.launch();
async function ctx(w=420,theme='light'){
  const c=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  return c;
}
// receipt with the phone now dialable
{
  const c=await ctx(420); const p=await c.newPage();
  await p.goto(`http://localhost:3100/ar/receipt/${sale}`,{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(500);
  console.log('RECEIPT>>>',(await p.evaluate(()=>document.querySelector('[data-testid=receipt-card]')?.innerText.replace(/\n+/g,' | ')))?.slice(0,300));
  await p.locator('[data-testid=receipt-card]').screenshot({path:'/downloads/shots/SET-receipt-on.png'});
  await c.close();
}
// settings branch rows: one «بيتطبع», rest «الرقم ناقص»
{
  const c=await ctx(1440); const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle',timeout:60000});
  await p.waitForSelector('[data-testid="settings-branches"]');
  await p.waitForTimeout(500);
  console.log('badges ok',await p.locator('[data-testid="settings-branches"] .badge-ok').count(),'warn',await p.locator('[data-testid="settings-branches"] .badge-warn').count());
  await p.locator('[data-testid="settings-branches"]').screenshot({path:'/downloads/shots/SET-branches.png'});
  await c.close();
}
await b.close();
// restore
await db.query(`update branches set phone=$1 where code='BR3'`,[original]);
const back=await db.query(`select phone from branches where code='BR3'`);
console.log('QA BR3 restored to', back.rows[0].phone);
await db.end();
