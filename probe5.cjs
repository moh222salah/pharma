const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();const errs=[];p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
const r=await p.goto('http://localhost:3100/ar/products',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2500);
console.log(JSON.stringify({status:r.status(),url:p.url(),title:await p.title(),hasBtn:await p.locator('[data-testid="products-scan-open"]').count(),body:(await p.locator('body').innerText()).slice(0,300),errs:errs.slice(0,4)},null,1));
await p.screenshot({path:'/tmp/probe5.png'});await b.close();})();
