import { chromium, devices } from "playwright";
const BASE="https://pharma-phi-three.vercel.app"; const PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
const seed=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844}});
const p0=await seed.newPage();
await p0.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
await p0.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p0.getByLabel("كلمة المرور").fill(PASS);
await p0.getByRole("button",{name:"تسجيل الدخول"}).click();
await p0.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:45000});
const state=await seed.storageState(); await seed.close();
for (const [w,theme] of [[390,"light"],[390,"dark"],[1440,"light"],[1440,"dark"]]) {
  const phone=w<768;
  const ctx=await b.newContext({viewport:{width:w,height:phone?844:900},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,storageState:state});
  await ctx.addInitScript((t)=>localStorage.setItem("pharma-theme",t), theme);
  const page=await ctx.newPage();
  const errs=[]; page.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
  await page.goto(`${BASE}/ar/today`,{waitUntil:"networkidle"});
  await page.waitForTimeout(1000);
  await page.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=350){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,110));}window.scrollTo(0,0);});
  await page.waitForTimeout(1400);
  const m=await page.evaluate(()=>({
    kpiRows:[...new Set([...document.querySelectorAll(".stat")].map(c=>Math.round(c.getBoundingClientRect().y)))].length,
    clip:[...document.querySelectorAll(".stat div.mt-1")].filter(e=>e.scrollWidth>e.clientWidth+1).length,
    needs:[...document.querySelectorAll("[data-need]")].map(e=>e.getAttribute("data-need")+":"+e.getAttribute("data-count")),
    hidden:[...document.querySelectorAll("[data-reveal]")].filter(s=>getComputedStyle(s).opacity!=="1").length,
    ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
  }));
  console.log(w, theme, JSON.stringify(m), "errors:", errs.length);
  await page.screenshot({path:`/downloads/shots/live-rebuild-${w}-${theme}.png`});
  await ctx.close();
}
await b.close();
