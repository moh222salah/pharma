import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
async function state(email,pass){
  const c=await b.newContext({viewport:{width:1280,height:900}}); const p=await c.newPage();
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill(email);
  await p.getByLabel("كلمة المرور").fill(pass);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  const s=await c.storageState(); await c.close(); return s;
}
const own=await state("p0.owner@pharma.local",OWN);
const cash=await state("p0.cashier@pharma.local",CASH);
for(const [w,th] of [[360,"light"],[393,"light"],[1440,"light"],[393,"dark"],[1440,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:own});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,90));});
  await p.goto(`${B}/ar/today`,{waitUntil:"networkidle"});
  await p.evaluate(async()=>{for(let i=0;i<14;i++){window.scrollBy(0,700);await new Promise(r=>setTimeout(r,110));}});
  await p.waitForTimeout(400);
  const m=await p.evaluate(()=>{
    const cs=getComputedStyle(document.documentElement);
    const card=document.querySelector(".card");
    return {ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      bg:cs.getPropertyValue("--bg").trim(), ink:cs.getPropertyValue("--ink").trim(),
      primary:cs.getPropertyValue("--primary").trim(), radius:card?getComputedStyle(card).borderRadius:null,
      shadow:card?getComputedStyle(card).boxShadow.slice(0,60):null,
      hidden:[...document.querySelectorAll("[data-reveal]")].filter(x=>getComputedStyle(x).opacity!=="1").length};});
  log(`today-${w}-${th}`,{...m,errors:errs.length});
  await p.screenshot({path:`/downloads/shots/id-${w}-${th}.png`,fullPage:w<500});
  await c.close();
}
for(const [w,th] of [[393,"light"],[1440,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:cash});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,90));});
  await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
  await p.waitForTimeout(900);
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
  log(`pos-${w}-${th}`,{...m,errors:errs.length});
  await p.screenshot({path:`/downloads/shots/id-pos-${w}-${th}.png`,fullPage:w<500});
  await c.close();
}
await b.close();
