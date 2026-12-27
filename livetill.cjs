const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
const BASE='https://pharma-phi-three.vercel.app';
(async()=>{
  const b=await chromium.launch(); const out={errs:[]};
  async function shot(w,h,file){
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'pharma-phi-three.vercel.app',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(15000);
    p.on('console',m=>{if(m.type()==='error')out.errs.push(m.text().slice(0,120));});
    p.on('pageerror',e=>out.errs.push('pageerror: '+e.message.slice(0,120)));
    await p.goto(BASE+'/ar/pos',{waitUntil:'networkidle',timeout:60000});
    await p.waitForTimeout(2500);
    const info=await p.evaluate(()=>{
      const r=s=>{const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom)};};
      return {url:location.pathname, dock:r('.dock'), cartTile:r('[data-testid="pos-float-cart"]'), wa:r('.wa-float'),
              bar:r('[data-testid="pos-cart-bar"]'), vh:innerHeight, vw:innerWidth,
              scrollW:document.documentElement.scrollWidth, login:location.pathname.includes('login')};
    });
    await p.screenshot({path:file});
    await c.close();
    return info;
  }
  out.p390=await shot(390,844,'/downloads/shots/PB-live-till-390.png');
  out.p1440=await shot(1440,900,'/downloads/shots/PB-live-till-1440.png');
  console.log(JSON.stringify(out,null,1)); await b.close();
})();
