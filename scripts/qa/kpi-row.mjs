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
for (const w of [360,390,768,1024,1440]) {
  const phone=w<768;
  const ctx=await b.newContext({viewport:{width:w,height:phone?844:900},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,storageState:state});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","light"));
  const page=await ctx.newPage();
  await page.goto(`${BASE}/ar/today`,{waitUntil:"networkidle"});
  await page.waitForTimeout(900);
  const m=await page.evaluate(()=>{
    const cards=[...document.querySelectorAll(".stat")];
    const ys=[...new Set(cards.map(c=>Math.round(c.getBoundingClientRect().y)))];
    const clipped=cards.filter(c=>{const v=c.querySelector("div.mt-1");return v&&v.scrollWidth>v.clientWidth+1;}).length;
    return {n:cards.length,rows:ys.length,heights:[...new Set(cards.map(c=>Math.round(c.getBoundingClientRect().height)))],
      widths:[...new Set(cards.map(c=>Math.round(c.getBoundingClientRect().width)))],clipped,
      ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(w, JSON.stringify(m));
  await page.screenshot({path:`/downloads/shots/kpi-${w}.png`});
  await ctx.close();
}
await b.close();
