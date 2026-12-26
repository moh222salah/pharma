import { chromium } from 'playwright';
import fs from 'fs';
const token=fs.readFileSync('/tmp/tok-qa','utf8').trim();
const b=await chromium.launch();
for (const [theme,w] of [['light',1440],['dark',1440],['light',390]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:2,storageState:{cookies:[{name:'pharma_session',value:token,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await p.goto('http://localhost:3100/ar/users',{waitUntil:'networkidle',timeout:60000});
  await p.waitForTimeout(800);
  // the pharmacist row's editor
  const row=p.locator('tr', {hasText:'صيدلي'}).filter({hasText:'pharmacist@pharma.local'}).first();
  const btn=row.locator('[data-testid^="edit-perms-"]').first();
  await btn.click();
  await p.waitForTimeout(600);
  const counts=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="perm-count-"]')].map(e=>e.getAttribute('data-testid')+':'+e.textContent.trim()));
  console.log(theme,w,'counts',JSON.stringify(counts),'errs',errs.length);
  await p.locator('[data-testid=perm-modal]').screenshot({path:`/downloads/shots/PM-${theme}-${w}.png`});
  await c.close();
}
await b.close();
