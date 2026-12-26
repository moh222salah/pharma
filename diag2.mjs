import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-qa','utf8').trim();
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:4,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
const p=await c.newPage();
await p.goto('http://localhost:3100/ar/users',{waitUntil:'networkidle',timeout:60000});
await p.waitForTimeout(700);
await p.locator('tr', {hasText:'pharmacist@pharma.local'}).first().locator('[data-testid^="edit-perms-"]').first().click();
await p.waitForTimeout(400);
console.log(JSON.stringify(await p.evaluate(()=>{
  const e=document.querySelector('.perm-work-en');
  const cs=getComputedStyle(e);
  const m=(t,f)=>{const s=document.createElement('span');s.textContent=t;s.style.font=`${cs.fontSize} ${cs.fontFamily}`;s.style.whiteSpace='pre';document.body.appendChild(s);const w=s.getBoundingClientRect().width;s.remove();return Math.round(w*10)/10;};
  return {withSpaces:m('Opens the home screen'), without:m('Opens the home screen'.replace(/ /g,''))};
})));
const el=p.locator('.perm-work-en').first();
await el.screenshot({path:'/downloads/shots/EN-line.png'});
await b.close();
