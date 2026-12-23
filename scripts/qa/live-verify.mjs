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
for (const w of [1024,390]) {
  const phone=w<768;
  const ctx=await b.newContext({viewport:{width:w,height:phone?844:900},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,storageState:state});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","light"));
  const page=await ctx.newPage();
  const errs=[]; page.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
  await page.goto(`${BASE}/ar/pos`,{waitUntil:"networkidle"});
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(1200);
  const m=await page.evaluate(()=>{
    const cards=[...document.querySelectorAll('[data-testid^="pos-product-"]')];
    const rows={}; cards.forEach(c=>{const r=c.getBoundingClientRect();(rows[Math.round(r.y)]||=[]).push(1);});
    return {cards:cards.length,cols:rows[Object.keys(rows)[0]].length,
      cutName:cards.filter(c=>{const t=c.querySelector("span.line-clamp-2");return t&&t.scrollHeight>t.clientHeight+1;}).length,
      cutPrice:cards.filter(c=>{const p=c.querySelector("span.font-bold");return p&&p.scrollWidth>p.clientWidth+1;}).length,
      heights:[...new Set(cards.map(c=>Math.round(c.getBoundingClientRect().height)))],
      ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth};
  });
  console.log(w, JSON.stringify(m), "errors:", errs.length);
  await page.screenshot({path:`/downloads/shots/lv-pos-${w}.png`});
  await ctx.close();
}
await b.close();
