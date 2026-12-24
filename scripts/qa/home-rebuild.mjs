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
for (const [w,theme] of [[360,"light"],[390,"light"],[390,"dark"],[768,"light"],[1024,"light"],[1440,"light"],[1440,"dark"]]) {
  const phone=w<768;
  const ctx=await b.newContext({viewport:{width:w,height:phone?844:900},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,storageState:state});
  await ctx.addInitScript((t)=>localStorage.setItem("pharma-theme",t), theme);
  const page=await ctx.newPage();
  const errs=[]; page.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
  await page.goto(`${BASE}/ar/today`,{waitUntil:"networkidle"});
  await page.waitForTimeout(700);
  await page.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,70));}window.scrollTo(0,0);});
  await page.waitForTimeout(1400);
  const m=await page.evaluate(()=>{
    const cards=[...document.querySelectorAll(".stat")];
    const clip=[...document.querySelectorAll(".stat div.mt-1")].filter(e=>e.scrollWidth>e.clientWidth+1).length;
    const needs=[...document.querySelectorAll("[data-need]")].map(e=>e.getAttribute("data-need")+":"+e.getAttribute("data-count"));
    const rows=document.querySelectorAll("section a[href*='/receipt/']").length;
    return {kpiRows:[...new Set(cards.map(c=>Math.round(c.getBoundingClientRect().y)))].length,stats:cards.length,clip,
      needs, spark:!!document.querySelector("[data-hero-spark]"), receiptRows:rows,
      ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      hiddenSections:[...document.querySelectorAll("[data-reveal]")].filter(s=>getComputedStyle(s).opacity!=="1").length};
  });
  console.log(w, theme, JSON.stringify(m), "errors:", errs.length);
  await page.screenshot({path:`/downloads/shots/rebuild-${w}-${theme}.png`});
  await ctx.close();
}
await b.close();
