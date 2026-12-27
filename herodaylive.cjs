const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
const BASE='https://pharma-phi-three.vercel.app';
(async()=>{
  const b=await chromium.launch();
  const shots=[[390,844,'ar','light'],[768,1024,'ar','light'],[1440,900,'ar','light'],[390,844,'en','light'],[390,844,'ar','dark']];
  for(const [w,h,loc,theme] of shots){
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:loc==='ar'?'ar-EG':'en-US'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'pharma-phi-three.vercel.app',path:'/'}]);
    await c.addInitScript((t)=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
    const p=await c.newPage(); p.setDefaultTimeout(20000);
    const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120));});
    await p.goto(BASE+'/'+loc+'/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2600);
    await p.evaluate((t)=>{document.documentElement.dataset.theme=t;},theme);
    await p.waitForTimeout(600);
    const hero=p.locator('.phx').first();
    await hero.screenshot({path:`/downloads/shots/LIVEDAY-${w}-${loc}-${theme}.png`});
    const m=await p.evaluate(()=>{
      const el=document.querySelector('.phx'); const r=el.getBoundingClientRect();
      const cs=getComputedStyle(el);
      const chip=document.querySelector('.phx-statuschip'); const search=document.querySelector('.phx-search');
      const row=document.querySelector('.phx-row');
      const kids=[...document.querySelectorAll('.phx-row > *')].map(k=>{const b=k.getBoundingClientRect();return {w:Math.round(b.width),h:Math.round(b.height)};});
      return {hero:{w:Math.round(r.width),h:Math.round(r.height)}, color:cs.color, bg:getComputedStyle(document.querySelector('.phx-field')).backgroundImage.slice(0,80),
        chipColor:chip?getComputedStyle(chip).color:null, searchBg:search?getComputedStyle(search).backgroundColor:null,
        rowKids:kids, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth};
    });
    console.log(w,loc,theme,JSON.stringify(m), 'ERR', errs.length);
    await c.close();
  }
  await b.close();
})();
