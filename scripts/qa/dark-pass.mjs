import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const c0=await b.newContext({viewport:{width:1280,height:900}}); const p0=await c0.newPage();
await p0.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(OWN);
await p0.getByRole("button",{name:"تسجيل الدخول"}).click();
await p0.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
const st=await c0.storageState(); await c0.close();
for(const [w,th] of [[393,"dark"],[1440,"dark"],[393,"light"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:st});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,60));});
  await p.goto(`${B}/ar/today`,{waitUntil:"networkidle"});
  await p.waitForTimeout(1200);
  const m=await p.evaluate(()=>{const cs=getComputedStyle(document.documentElement);
    const card=document.querySelector(".card");
    return {ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      bg:cs.getPropertyValue("--bg").trim(), surface:cs.getPropertyValue("--surface").trim(),
      cardBg:card?getComputedStyle(card).backgroundColor:null,
      calm:!!document.querySelector("[data-needs-calm]"),
      cat:["--cat-1","--cat-2","--cat-3"].map(k=>cs.getPropertyValue(k).trim())};});
  log(`${w}-${th}`,{...m,errors:errs.length});
  await p.screenshot({path:`/downloads/shots/dk-${w}-${th}.png`,fullPage:w<500});
  await c.close();
}
await b.close();
