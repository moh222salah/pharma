const { chromium } = require('playwright');
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  const p=await c.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200));});
  p.on('pageerror',e=>errs.push('pageerror: '+e.message.slice(0,200)));
  await p.goto('https://pharma-phi-three.vercel.app/ar/login',{waitUntil:'networkidle',timeout:45000});
  await p.waitForTimeout(1500);
  const info=await p.evaluate(()=>({title:document.title, h:document.body.innerText.trim().slice(0,120).replace(/\n/g,' | '), w:document.documentElement.scrollWidth, vw:innerWidth}));
  await p.screenshot({path:'/downloads/shots/LIVE2-login-390.png'});
  console.log(JSON.stringify({info,errs},null,1));
  await b.close();
})();
