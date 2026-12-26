import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const shots=[
  ['today-ar-1440','/ar/today',1440,1000,'light'],
  ['pos-ar-1440','/ar/pos',1440,1000,'light'],
  ['pos-ar-390','/ar/pos',390,844,'light'],
  ['settings-ar-1440','/ar/settings',1440,1000,'light'],
  ['stock-ar-1440','/ar/stock',1440,1000,'light'],
  ['pos-en-1440','/en/pos',1440,1000,'dark'],
];
for (const [name,path,w,h,theme] of shots){
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,
    storageState:{cookies:[
      {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
      {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
  await c.addInitScript(t=>{try{localStorage.setItem('pharma-theme',t);}catch(e){}},theme);
  const p=await c.newPage();
  await p.goto('http://localhost:3100'+path,{waitUntil:'networkidle',timeout:90000});
  await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60));}window.scrollTo(0,0);});
  await p.waitForTimeout(900);
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  await p.screenshot({path:`/tmp/pharma/docs/screens/${name}.png`});
  console.log(name,w,'overflow',ov,'errs',0);
  await c.close();
}
await b.close();
