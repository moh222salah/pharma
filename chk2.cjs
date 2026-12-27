const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:1440,height:900},locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage();
  await p.goto('http://localhost:3100/ar/settings',{waitUntil:'networkidle'});
  const r=await p.evaluate(async()=>{
    const j=await (await fetch('/api/export/backup')).json();
    const uk=j.tables.users? Object.keys(j.tables.users[0]||{}) : [];
    const sk=(j.tables.settings||[]).map(s=>s.key);
    return {userKeys:uk, settingKeys:sk, sampleSetting:(j.tables.settings||[]).slice(0,12)};
  });
  console.log(JSON.stringify(r,null,1)); await b.close();
})();
