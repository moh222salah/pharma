import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
async function st(email,pass){
  const c=await b.newContext({viewport:{width:1280,height:900}}); const p=await c.newPage();
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill(email);
  await p.getByLabel("كلمة المرور").fill(pass);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  for(let i=0;i<15;i++){await p.waitForTimeout(1500); if(!p.url().includes("/login")) break;}
  const s=await c.storageState(); await c.close(); return s;
}
const own=await st("p0.owner@pharma.local",OWN);
const cash=await st("p0.cashier@pharma.local",CASH);
for(const [page,stt,email] of [["today",own,"own"],["pos",cash,"cash"]]){
  for(const [w,th] of [[360,"light"],[393,"light"],[393,"dark"],[1440,"light"],[1440,"dark"]]){
    const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:stt});
    await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
    const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,60));});
    await p.goto(`${B}/ar/${page}`,{waitUntil:"networkidle"});
    await p.waitForTimeout(1200);
    const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      cards:document.querySelectorAll(".card").length,
      money:document.querySelectorAll(".money-card").length}));
    log(`${page}-${w}-${th}`,{...m,errors:errs.length});
    await p.screenshot({path:`/downloads/shots/L-ident-${page}-${w}-${th}.png`,fullPage:w<500});
    await c.close();
  }
}
await b.close();
