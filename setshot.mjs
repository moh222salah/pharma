import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const cashier=fs.readFileSync('/tmp/tok-qa-cashier','utf8').trim();
const base='http://localhost:3100';
const b=await chromium.launch();

async function open(tok,theme,w,path){
  const c=await b.newContext({viewport:{width:w,height:w<=390?844:1000},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:tok,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  p.on('pageerror',e=>errs.push('pageerror: '+e.message));
  await p.goto(base+path,{waitUntil:'networkidle',timeout:90000});
  return {c,p,errs};
}
const metrics=async(p)=>({
  ov: await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),
  small: await p.evaluate(()=>[...document.querySelectorAll('a,button,input,select,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.height<44||r.width<44);}).map(e=>(e.getAttribute('data-testid')||e.textContent?.trim().slice(0,24)||e.tagName)+':'+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height))),
});

// 1. owner light 1440
{
  const {c,p,errs}=await open(owner,'light',1440,'/ar/settings');
  await p.waitForSelector('[data-testid="settings-receipt"]',{timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,80));}window.scrollTo(0,0);});
  await p.waitForTimeout(800);
  console.log('AR1440',JSON.stringify(await metrics(p)),'errs',errs.length,errs.slice(0,3));
  const sw=await p.evaluate(()=>[...document.querySelectorAll('[role="switch"]')].map(e=>e.getAttribute('data-testid')+':'+e.getAttribute('aria-checked')));
  console.log('switches',sw);
  await p.screenshot({path:'/downloads/shots/SET-light-1440.png',fullPage:true});

  // turn both on, watch the preview
  await p.click('[data-testid="settings-show-address"]');
  await p.click('[data-testid="settings-show-phone"]');
  await p.waitForTimeout(400);
  const prev=await p.evaluate(()=>document.querySelector('[data-testid="settings-preview"]')?.innerText);
  console.log('PREVIEW-ON>>>',JSON.stringify(prev));
  const warn=await p.locator('[data-testid="settings-branches"] .badge-warn').count();
  const okb=await p.locator('[data-testid="settings-branches"] .badge-ok').count();
  console.log('phone badges warn',warn,'ok',okb);
  await p.locator('[data-testid="settings-receipt"]').screenshot({path:'/downloads/shots/SET-toggles-on.png'});
  await p.click('[data-testid="settings-receipt-save"]');
  await p.waitForTimeout(1200);
  console.log('note',await p.locator('[data-testid="settings-note"]').count(), await p.locator('[data-testid="settings-note"]').innerText().catch(()=>''));
  await p.screenshot({path:'/downloads/shots/SET-light-1440-saved.png',fullPage:true});
  await c.close();
}

// 2. dark 1440
{
  const {c,p,errs}=await open(owner,'dark',1440,'/ar/settings');
  await p.waitForSelector('[data-testid="settings-receipt"]',{timeout:60000});
  await p.waitForTimeout(600);
  console.log('AR1440-dark',JSON.stringify(await metrics(p)),'errs',errs.length);
  await p.screenshot({path:'/downloads/shots/SET-dark-1440.png',fullPage:true});
  await c.close();
}

// 3. 390 light
{
  const {c,p,errs}=await open(owner,'light',390,'/ar/settings');
  await p.waitForSelector('[data-testid="settings-receipt"]',{timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=300){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,70));}window.scrollTo(0,0);});
  await p.waitForTimeout(600);
  console.log('AR390',JSON.stringify(await metrics(p)),'errs',errs.length);
  await p.screenshot({path:'/downloads/shots/SET-light-390.png',fullPage:true});
  await c.close();
}

// 4. English 1440
{
  const {c,p,errs}=await open(owner,'light',1440,'/en/settings');
  await p.waitForSelector('[data-testid="settings-receipt"]',{timeout:60000});
  await p.waitForTimeout(600);
  console.log('EN1440',JSON.stringify(await metrics(p)),'errs',errs.length);
  await p.screenshot({path:'/downloads/shots/SET-en-1440.png',fullPage:true});
  await c.close();
}

// 5. cashier must not reach it
{
  const {c,p}=await open(cashier,'light',1440,'/ar/settings');
  await p.waitForTimeout(1500);
  console.log('CASHIER-URL',p.url());
  await c.close();
}
await b.close();
