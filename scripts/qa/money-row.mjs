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
for(const [w,th] of [[360,"light"],[393,"light"],[1440,"light"],[393,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:st});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,80));});
  await p.goto(`${B}/ar/today`,{waitUntil:"networkidle"});
  await p.waitForTimeout(900);
  const m=await p.evaluate(()=>{
    const cards=[...document.querySelectorAll(".money-card")];
    return {ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      cards:cards.length,
      wrapped:cards.filter(c=>{const v=c.querySelector("div[dir='ltr']");return v&&v.getBoundingClientRect().height>26}).length,
      rows:new Set(cards.map(c=>Math.round(c.getBoundingClientRect().y))).size,
      heroText:document.querySelector(".hero-dash-fig-value")?.textContent};});
  log(`${w}-${th}`,{...m,errors:errs.length});
  await p.screenshot({path:`/downloads/shots/money-${w}-${th}.png`,fullPage:w<500});
  await c.close();
}
await b.close();
