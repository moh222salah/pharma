import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const base=await b.newContext({viewport:{width:1280,height:900}});
const lp=await base.newPage();
await lp.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await lp.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await lp.getByLabel("كلمة المرور").fill(CASH);
await lp.getByRole("button",{name:"تسجيل الدخول"}).click();
for(let i=0;i<15;i++){await lp.waitForTimeout(1500); if(!lp.url().includes("/login")) break;}
log("login",lp.url().includes("/login")?"failed":"ok");
const state=await base.storageState(); await base.close();
for(const [w,th] of [[1440,"light"],[1440,"dark"],[390,"light"],[390,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},storageState:state});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,100));});
  await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
  await p.waitForTimeout(600);
  const m=await p.evaluate(()=>({
    tiles:[...document.querySelectorAll(".stat")].map(e=>e.innerText.replace(/\n+/g," | ")),
    voidedRows:document.querySelectorAll("[data-voided-shifts] ul > li").length,
    reasons:[...document.querySelectorAll("[data-voided-shifts] ul > li")].map(li=>li.innerText.replace(/\s+/g," ").slice(0,140)),
    ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
  log(`live-${w}-${th}`,{...m,consoleErrors:errs.length});
  await p.locator("[data-voided-shifts]").scrollIntoViewIfNeeded();
  await p.screenshot({path:`/downloads/shots/L-void-${w}-${th}.png`,fullPage:w===390});
  await c.close();
}
await b.close();
