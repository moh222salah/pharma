import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
async function st(email,pass){
  const c=await b.newContext({viewport:{width:1280,height:900}}); const p=await c.newPage();
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill(email);
  await p.getByLabel("كلمة المرور").fill(pass);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  const s=await c.storageState(); await c.close(); return s;
}
const own=await st("p0.owner@pharma.local",OWN);
const cash=await st("p0.cashier@pharma.local",CASH);
const pages=["today","pos","stock","products","sales","returns","shifts","customers","reports","users","audit","import","availability","labels","purchases","transfers","print"];
for(const w of [360,393,1440]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:w===1440?own:cash});
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,60));});
  const bad=[];
  for(const path of pages){
    await p.goto(`${B}/ar/${path}`,{waitUntil:"domcontentloaded"});
    await p.waitForTimeout(700);
    const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      cards:document.querySelectorAll(".card").length}));
    if(m.ovf>0) bad.push(`${path}:${m.ovf}`);
  }
  log(`sweep-${w}`,{overflowing:bad,errors:errs.length});
  await c.close();
}
await b.close();
