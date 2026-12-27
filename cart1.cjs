const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const OUT={};
async function page(b,w,h){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(9000);
  p.on('console',m=>{if(m.type()==='error')OUT.errs=(OUT.errs||[]).concat(m.text().slice(0,160));});
  p.on('pageerror',e=>OUT.errs=(OUT.errs||[]).concat('pageerror: '+e.message.slice(0,160)));
  return {c,p};
}
async function addTwo(p){
  const cards=p.locator('[data-testid^="pos-product-"]');
  await cards.nth(0).evaluate(el=>el.click());
  await p.waitForTimeout(350);
  await p.locator('[data-testid^="pos-product-"]').nth(1).evaluate(el=>el.click());
  await p.waitForTimeout(500);
}
(async()=>{
  const b=await chromium.launch();
  // ---------- 390
  let {c,p}=await page(b,390,844);
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  OUT.p390_rest=await p.evaluate(()=>{
    const r=s=>{const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom)};};
    const slot=document.getElementById('dock-cart-slot');
    return {dock:r('.dock'), cartTile:r('[data-testid="pos-float-cart"]'), slotChildren:slot?slot.children.length:null,
            wa:r('.wa-float'), oldPill:!!document.querySelector('.cart-pill'), corner:!!document.querySelector('.pos-cart-corner'),
            scrollW:document.documentElement.scrollWidth, vw:innerWidth, waAboveDock:(r('.wa-float')&&r('.dock'))?r('.wa-float').bottom<=r('.dock').y:null};
  });
  await p.screenshot({path:'/downloads/shots/P7-pos-390.png'});
  await addTwo(p);
  await p.locator('[data-testid="pos-float-cart"]').evaluate(el=>el.click());
  await p.waitForTimeout(700);
  OUT.win390=await p.evaluate(()=>{
    const el=document.querySelector('[data-testid="pos-cart-window"]'); const b=el.getBoundingClientRect();
    return {w:Math.round(b.width),h:Math.round(b.height),cx:Math.round(b.x+b.width/2),cy:Math.round(b.y+b.height/2),
            vw:innerWidth,vh:innerHeight,pctW:+(b.width/innerWidth*100).toFixed(1),pctH:+(b.height/innerHeight*100).toFixed(1),
            backdrop:!!document.querySelector('.cart-backdrop'), radius:getComputedStyle(el).borderRadius,
            lines:document.querySelectorAll('.cart-line').length, total:(document.querySelector('[data-testid="pos-total"]')||{}).textContent};
  });
  await p.screenshot({path:'/downloads/shots/P7-cart-390.png'});
  await c.close();

  // ---------- 1440
  ({c,p}=await page(b,1440,900));
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  await addTwo(p);
  OUT.p1440_rest=await p.evaluate(()=>{
    const r=s=>{const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom)};};
    return {bar:r('[data-testid="pos-cart-bar"]'), vh:innerHeight, flush:(r('[data-testid="pos-cart-bar"]')||{}).bottom===innerHeight,
            wa:r('.wa-float'), waAboveBar:(r('.wa-float')&&r('[data-testid="pos-cart-bar"]'))?r('.wa-float').bottom<=r('[data-testid="pos-cart-bar"]').y:null,
            showMore:r('[data-testid="pos-show-more"]'), dockVisible:(()=>{const d=document.querySelector('.dock'); return d?getComputedStyle(d).display:null;})(),
            scrollW:document.documentElement.scrollWidth, vw:innerWidth};
  });
  await p.screenshot({path:'/downloads/shots/P7-pos-1440.png'});
  // scroll to the end: the last row and the show-more control must clear the bar
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await p.waitForTimeout(600);
  OUT.p1440_end=await p.evaluate(()=>{
    const r=s=>{const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {y:Math.round(b.y),bottom:Math.round(b.bottom)};};
    const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')]; const last=cards[cards.length-1].getBoundingClientRect();
    return {bar:r('[data-testid="pos-cart-bar"]'), lastCardBottom:Math.round(last.bottom), showMore:r('[data-testid="pos-show-more"]')};
  });
  await p.screenshot({path:'/downloads/shots/P7-pos-1440-end.png'});
  await p.evaluate(()=>window.scrollTo(0,0)); await p.waitForTimeout(400);
  await p.locator('[data-testid="pos-cart-bar"]').evaluate(el=>el.click());
  await p.waitForTimeout(700);
  OUT.win1440=await p.evaluate(()=>{
    const el=document.querySelector('[data-testid="pos-cart-window"]'); const b=el.getBoundingClientRect();
    return {w:Math.round(b.width),h:Math.round(b.height),cx:Math.round(b.x+b.width/2),cy:Math.round(b.y+b.height/2),
            vw:innerWidth,vh:innerHeight,pctW:+(b.width/innerWidth*100).toFixed(1),pctH:+(b.height/innerHeight*100).toFixed(1)};
  });
  await p.screenshot({path:'/downloads/shots/P7-cart-1440.png'});
  await c.close();

  // ---------- 1440 settings: header + menu fits
  ({c,p}=await page(b,1440,900));
  await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
  OUT.settings1440=await p.evaluate(()=>{
    const r=s=>{const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom)};};
    const vis=el=>{if(!el) return null; const b=el.getBoundingClientRect(); const cs=getComputedStyle(el); return cs.display!=='none'&&cs.visibility!=='hidden'&&b.width>0;};
    const hm=document.querySelector('[data-testid="header-menu"]'); const so=document.querySelector('[data-testid="header-signout"]');
    const nav=document.querySelector('aside.side .side-scroll'); const set=document.querySelector('[data-testid="nav-settings"]');
    const sb=set?set.getBoundingClientRect():null;
    return {hamburgerVisible:vis(hm), signoutVisible:vis(so), signoutRect:r('[data-testid="header-signout"]'),
            navScroll:{client:nav?nav.clientHeight:null, scroll:nav?nav.scrollHeight:null, over:nav?nav.scrollHeight-nav.clientHeight:null},
            settingsBottom:sb?Math.round(sb.bottom):null, vh:innerHeight,
            settingsFullyVisible: sb ? (sb.bottom<=innerHeight && sb.top>=0) : null,
            rowH: (()=>{const l=document.querySelector('aside.side .nav-link'); return l?Math.round(l.getBoundingClientRect().height):null;})()};
  });
  await p.screenshot({path:'/downloads/shots/P7-settings-1440.png'});
  await p.screenshot({path:'/downloads/shots/P7-settings-head-1440.png',clip:{x:0,y:0,width:1440,height:120}});
  await c.close();

  // ---------- 390 drawer
  ({c,p}=await page(b,390,844));
  await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
  await p.locator('[data-testid="header-menu"]').evaluate(el=>el.click()); await p.waitForTimeout(700);
  OUT.drawer390=await p.evaluate(()=>{
    const r=s=>{const el=document.querySelector(s); if(!el) return null; const b=el.getBoundingClientRect(); return {y:Math.round(b.y),h:Math.round(b.height),bottom:Math.round(b.bottom)};};
    const pill=document.querySelector('[data-testid="drawer-sync"]');
    return {sync:r('[data-testid="drawer-sync"]'), syncBottom:pill?Math.round(pill.getBoundingClientRect().bottom):null,
            card:r('[data-testid="account-card-body"]'), vh:innerHeight,
            syncClipped: pill? pill.getBoundingClientRect().bottom>innerHeight : null};
  });
  await p.screenshot({path:'/downloads/shots/P7-drawer-390.png'});
  await c.close();
  await b.close();
  console.log(JSON.stringify(OUT,null,1));
})();
