const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
  const b=await chromium.launch();
  const out={};
  for (const [w,h,tag] of [[390,844,'390'],[1440,900,'1440']]) {
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
    const p=await c.newPage(); p.setDefaultTimeout(9000); const errs=[];
    p.on('pageerror',e=>errs.push(e.message));
    // cashier with two items in the cart
    await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1800);
    for (let i=0;i<2;i++){
      const add=p.locator('[data-testid^="pos-product-"]').nth(i);
      if (await add.count()) await add.evaluate(el=>el.click());
      await p.waitForTimeout(500);
    }
    await p.waitForTimeout(800);
    out['pos_'+tag]={
      shop: await p.evaluate(()=>document.querySelector('[data-testid="pos-shop-name"]')?.textContent??null),
      headerShop: await p.evaluate(()=>document.querySelector('[data-testid="header-shop-name"]')?.textContent??null),
      signout: await p.evaluate(()=>document.querySelectorAll('[data-testid="header-signout"]').length),
      pill: await p.evaluate(()=>{const el=document.querySelector('.cart-pill');if(!el)return null;const r=el.getBoundingClientRect();return {count:document.querySelector('[data-testid="pos-float-count"]')?.textContent,total:document.querySelector('[data-testid="pos-float-total"]')?.textContent,x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),vw:innerWidth,vh:innerHeight};}),
      whatsapp: await p.evaluate(()=>{const a=document.querySelector('[data-testid="dock-whatsapp"], [data-testid="side-whatsapp"]');return a?(a.getAttribute('href')||a.tagName):null;}),
    };
    await p.screenshot({path:`/downloads/shots/SHOP-pos-${tag}.png`, fullPage:false});
    // a screen that is not the cashier
    await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'}); await p.waitForTimeout(1400);
    out['products_'+tag]={
      pill: await p.evaluate(()=>document.querySelectorAll('.cart-pill').length),
      whatsapp: await p.evaluate(()=>{const a=document.querySelector('[data-testid="dock-whatsapp"], [data-testid="side-whatsapp"]');return a?(a.getAttribute('href')||a.tagName):null;}),
      headerShop: await p.evaluate(()=>document.querySelector('[data-testid="header-shop-name"]')?.textContent??null),
      signout: await p.evaluate(()=>document.querySelectorAll('[data-testid="header-signout"]').length),
    };
    await p.screenshot({path:`/downloads/shots/SHOP-products-${tag}.png`});
    out['errs_'+tag]=errs.slice(0,2);
    await c.close();
  }
  console.log(JSON.stringify(out,null,1));
  await b.close();
})();
