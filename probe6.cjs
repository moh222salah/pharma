const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120))});
const r=await p.goto('http://localhost:3100/ar/pos',{waitUntil:'domcontentloaded'});await p.waitForTimeout(2500);
console.log(JSON.stringify({status:r.status(),url:p.url(),body:(await p.locator('body').innerText()).slice(0,200).replace(/\n/g,'|'),errs:errs.slice(0,4)}));
await b.close();})();
