import { chromium } from 'playwright';
const B='https://pharma-phi-three.vercel.app';
const b=await chromium.launch();
for (const [theme,w] of [['light',390],['dark',390],['light',1440],['dark',1440]]) {
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:2,colorScheme:theme});
  const p=await c.newPage();
  await p.goto(B+'/ar/today',{waitUntil:'networkidle',timeout:60000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));}window.scrollTo(0,0);});
  await p.waitForTimeout(1200);
  await p.screenshot({path:`/downloads/shots/LIVE-${theme}-${w}.png`,fullPage:true});
  await c.close();
}
await b.close(); console.log('ok');
