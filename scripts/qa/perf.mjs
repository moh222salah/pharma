import { chromium } from "@playwright/test";
const BASE=process.env.BASE||"http://127.0.0.1:3100";
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844}});
const page=await ctx.newPage();
await page.goto(BASE+"/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button",{name:"تسجيل الدخول"}).click();
await page.waitForURL(/\/ar\/today/);
const out={};
for (const p of ["today","pos"]) {
  await page.goto(`${BASE}/ar/${p}`, {waitUntil:"load"});
  await page.waitForTimeout(2500);
  const m=await page.evaluate(()=>new Promise(resolve=>{
    const res={lcp:0, cls:0, inp:0};
    try {
      new PerformanceObserver(l=>{for(const e of l.getEntries()) res.lcp=Math.max(res.lcp, e.startTime);}).observe({type:"largest-contentful-paint",buffered:true});
      new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) res.cls+=e.value;}).observe({type:"layout-shift",buffered:true});
      new PerformanceObserver(l=>{for(const e of l.getEntries()) res.inp=Math.max(res.inp, e.duration);}).observe({type:"event",buffered:true, durationThreshold:16});
    } catch {}
    setTimeout(()=>resolve(res), 1200);
  }));
  out[p]=m;
}
// a real interaction for INP on the till
await page.goto(`${BASE}/ar/pos`);
await page.getByTestId("pos-search").waitFor();
await page.waitForTimeout(1200);
const inp=await page.evaluate(()=>new Promise(resolve=>{
  let worst=0;
  new PerformanceObserver(l=>{for(const e of l.getEntries()) worst=Math.max(worst,e.duration);}).observe({type:"event",buffered:true,durationThreshold:16});
  const input=document.querySelector('[data-testid="pos-search"]');
  input.focus();
  const t0=performance.now();
  for (const ch of "para") { input.value+=ch; input.dispatchEvent(new Event("input",{bubbles:true})); }
  requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({worst, elapsed: performance.now()-t0})));
}));
out.posInteraction=inp;
console.log(JSON.stringify(out,null,1));
await b.close();
