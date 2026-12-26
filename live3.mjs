import { chromium } from 'playwright';
import fs from 'fs';
const B='https://pharma-phi-three.vercel.app';
const token=fs.readFileSync('/tmp/tok-moh222salah','utf8').trim();
const b=await chromium.launch();
for (const theme of ['light','dark']) {
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,
    storageState:{cookies:[{name:'pharma_session',value:token,domain:'pharma-phi-three.vercel.app',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}}, theme);
  const p=await c.newPage();
  await p.goto(B+'/ar/today',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
  await p.waitForTimeout(1000);
  // the ticker row + the four-chart row, one frame
  const tk=await p.$('[data-needs-ticker]');
  const row=await p.$('div.xl\\:grid-cols-4');
  const tkBox=await tk.boundingBox(); const rowBox=await row.boundingBox();
  await p.screenshot({path:`/downloads/shots/V2-${theme}-1440.png`, clip:{x:0,y:tkBox.y-16,width:1440,height:(rowBox.y+rowBox.height)-(tkBox.y-16)+16}});
  for (const s of await p.$$('div.xl\\:grid-cols-4 > section')) {
    const t=await s.$eval('h2',e=>e.textContent).catch(()=>'');
    if (t && t.includes('بالساعة')) await s.screenshot({path:`/downloads/shots/V2-hours-${theme}.png`});
  }
  await c.close();
}
await b.close(); console.log('ok');
