import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const CASHIER_ID='91a87b56-7901-4775-a0d2-313631d35d23';
const b=await chromium.launch();
for (const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage();
  await p.context().addCookies([{name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded'});
  await p.waitForTimeout(700);
  await p.evaluate(async(id)=>{await fetch(`/api/users/${id}/impersonate`,{method:'POST'});},CASHIER_ID);
  await p.goto('http://localhost:3100/ar/today',{waitUntil:'domcontentloaded',timeout:60000});
  await p.waitForTimeout(2500);
  // reveal every section before the frame: the scroll animation is why the first shots looked empty
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}window.scrollTo(0,0);});
  await p.waitForTimeout(900);
  const vis=await p.evaluate(()=>[...document.querySelectorAll('section')].map(s=>{const r=s.getBoundingClientRect();const st=getComputedStyle(s);
    return {t:(s.querySelector('h2')||{}).innerText||s.className.slice(0,20), op:st.opacity, h:Math.round(r.height)};}));
  console.log(theme, JSON.stringify(vis));
  await p.screenshot({path:`/downloads/shots/HOME2-${theme}-390.png`, fullPage:true});
  await c.close();
}
await b.close();
