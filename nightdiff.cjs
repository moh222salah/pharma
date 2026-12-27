const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
const OLD='https://pharma-542a0giqx-seniorex710s-projects.vercel.app';
const NEW='https://pharma-phi-three.vercel.app';
(async()=>{const b=await chromium.launch();
for(const [name,BASE] of [['OLD',OLD],['NEW',NEW]]){
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:new URL(BASE).hostname,path:'/'}]);
  await c.addInitScript(()=>{try{localStorage.setItem('pharma-theme','dark')}catch(e){}});
  const p=await c.newPage(); await p.goto(BASE+'/ar/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(3000);
  await p.evaluate(()=>{document.documentElement.dataset.theme='dark';}); await p.waitForTimeout(600);
  await p.locator('.phx').first().screenshot({path:`/downloads/shots/NIGHT-${name}.png`});
  const m=await p.evaluate(()=>{const g=(s,p)=>{const e=document.querySelector(s);return e?getComputedStyle(e)[p]:null;};
    return {chipBg:g('.phx-statuschip','backgroundImage'),chipColor:g('.phx-statuschip','color'),chipBorder:g('.phx-statuschip','borderTopColor'),
      searchBg:g('.phx-search','backgroundColor'),searchShadow:g('.phx-search','boxShadow'),
      railBg:g('.pos-rail-btn','backgroundImage'),railColor:g('.pos-rail-btn','color'),
      scanBg:g('.phx-scan','backgroundImage'),scanBorder:g('.phx-scan','borderTopColor'),scanColor:g('.phx-scan','color'),
      barFill:g('.phx-scan-bars rect','fill'),inputColor:g('.phx-search input','color'),phColor:g('.phx-search input','color')};});
  console.log(name, JSON.stringify(m));
  await c.close();
}
await b.close();})();
