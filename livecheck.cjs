const { chromium } = require('playwright');
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ar-EG'});
  const p=await c.newPage(); const errs=[];
  p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,160))});
  p.on('pageerror',e=>errs.push('PE '+e.message.slice(0,160)));
  const r=await p.goto('https://pharma-phi-three.vercel.app/ar/login',{waitUntil:'networkidle',timeout:45000});
  await p.waitForTimeout(1500);
  const info=await p.evaluate(()=>{
    const bd=(window).__NEXT_DATA__?.buildId ?? null;
    const t=document.body.innerText.trim();
    return {buildId:bd, textLen:t.length, head:t.slice(0,80).replace(/\n/g,' | '), forms:document.querySelectorAll('input').length};
  });
  await p.screenshot({path:'/downloads/shots/LIVE-login-390.png'});
  console.log(JSON.stringify({status:r.status(),info,errs:errs.slice(0,5)},null,1));
  await b.close();
})();
