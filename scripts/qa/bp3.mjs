import { chromium, devices } from "playwright";
const BASE="http://127.0.0.1:3100"; const PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
const seed=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844}});
const p0=await seed.newPage();
await p0.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(PASS);
await p0.getByRole("button",{name:"تسجيل الدخول"}).click();
await p0.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
const state=await seed.storageState(); await seed.close();
const rows=[];
for(const w of [390,430,767,768,834,1024,1440]){
  const phone=w<768;
  const ctx=await b.newContext({viewport:{width:w,height:phone?844:900},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,storageState:state});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","light"));
  const page=await ctx.newPage();
  await page.goto(`${BASE}/ar/today`,{waitUntil:"networkidle"});
  await page.waitForTimeout(600);
  const m=await page.evaluate(()=>{const v=(el)=>{if(!el)return"absent";const s=getComputedStyle(el);const r=el.getBoundingClientRect();return s.display!=="none"&&r.height>0?"SHOWN":"hidden";};
    const h=document.querySelectorAll("header.app-header");
    return {cw:document.documentElement.clientWidth,laptop:v(h[0]),phone:v(h[1]),dock:v(document.querySelector(".dock")),aside:v(document.querySelector("aside.side")),ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,theme:getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()};});
  rows.push({w,...m});
  await page.screenshot({path:`/downloads/shots/bp-${w}.png`});
  await ctx.close();
}
console.log("w | laptopHdr | phoneHdr | dock | aside | ovf");
for(const r of rows) console.log(`${r.w} | ${r.laptop} | ${r.phone} | ${r.dock} | ${r.aside} | ${r.ovf}`);
// what 404s on settings
const ctx=await b.newContext({viewport:{width:1024,height:900},storageState:state});
const page=await ctx.newPage();
const missing=[];
page.on("response",r=>{if(r.status()===404)missing.push(r.url());});
await page.goto(`${BASE}/ar/settings`,{waitUntil:"networkidle"});
await page.waitForTimeout(1200);
console.log("404s on settings:",JSON.stringify([...new Set(missing)]));
await b.close();
