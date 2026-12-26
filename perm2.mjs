import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-qa','utf8').trim();
const b=await chromium.launch();
for (const [theme,scroll] of [['light',false],['dark',true]]) {
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/users',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(800);
  await p.locator('tr', {hasText:'pharmacist@pharma.local'}).first().locator('[data-testid^="edit-perms-"]').first().click();
  await p.waitForTimeout(500);
  if (scroll) { await p.evaluate(()=>{const s=document.querySelector('.perm-scroll'); s.scrollTop=s.scrollHeight;}); await p.waitForTimeout(400); }
  const counts=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="perm-count-"]')].map(e=>e.textContent.trim()));
  console.log(theme,'counts',JSON.stringify(counts),'errs',errs.length);
  const last=await p.evaluate(()=>{const g=[...document.querySelectorAll('.perm-group')].at(-1); const f=document.querySelector('.perm-foot'); const gr=g.getBoundingClientRect(), fr=f.getBoundingClientRect(); return {groupBottom:Math.round(gr.bottom), footTop:Math.round(fr.top), overlap: gr.bottom > fr.top};});
  console.log(theme,'geometry',JSON.stringify(last));
  await p.locator('[data-testid=perm-modal]').screenshot({path:`/downloads/shots/PM2-${theme}-1440.png`});
  await c.close();
}
await b.close();
