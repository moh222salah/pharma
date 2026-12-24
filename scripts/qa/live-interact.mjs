import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app"; const PASS=process.env.P0_OWNER_PASS;
const out={};
const b=await chromium.launch();
async function login(ctx, locale){
  const p=await ctx.newPage();
  await p.goto(`${B}/${locale}/login`,{waitUntil:"domcontentloaded"});
  if(locale==="ar"){
    await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
    await p.getByLabel("كلمة المرور").fill(PASS);
    await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  } else {
    await p.getByLabel(/Email/).fill("p0.owner@pharma.local");
    await p.getByLabel(/Password/).fill(PASS);
    await p.getByRole("button",{name:/Sign in|Log in/i}).click();
  }
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  await p.close();
}

const ctx=await b.newContext({viewport:{width:1440,height:900}});
await login(ctx,"ar");
const page=await ctx.newPage();
const errs=[]; page.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
await page.goto(`${B}/ar/today`,{waitUntil:"networkidle"});
await page.waitForTimeout(800);

const tile=page.locator('[data-need="expiring"]');
await tile.scrollIntoViewIfNeeded();
await tile.focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(350);
const panel=page.locator("#needs-detail");
out.panelOpen=await panel.isVisible();
out.panelLinks=await panel.locator("a").count();
out.urlAfterOpen=page.url();
out.expandedAria=await tile.getAttribute("aria-expanded");
out.panelFirst=(await panel.locator("a").first().innerText()).replace(/\n/g," | ");
await panel.locator('button[aria-label="إغلاق"]').click();
await page.waitForTimeout(250);
out.panelClosed=(await page.locator("#needs-detail").count())===0;

const list=page.locator('[data-invoice-search]');
await list.scrollIntoViewIfNeeded();
out.beforeCount=await page.locator('[data-invoice-count]').innerText();
const serial=await page.locator('section:has([data-invoice-search]) ul li a span.font-mono').first().innerText();
await list.fill(serial.replace("#",""));
await page.waitForTimeout(250);
out.afterSerialCount=await page.locator('[data-invoice-count]').innerText();
await list.fill("999999");
await page.waitForTimeout(200);
out.noMatchShown=await page.getByText("لا شيء يطابق").first().isVisible();
await page.locator('section:has([data-invoice-search]) button[aria-label="مسح"]').click();
await page.waitForTimeout(200);
out.afterClear=await page.locator('[data-invoice-count]').innerText();
await page.locator('[data-invoice-chip="cash"]').click();
await page.waitForTimeout(250);
out.cashCount=await page.locator('[data-invoice-count]').innerText();
await page.locator('[data-invoice-chip="all"]').click();
await page.waitForTimeout(150);
const more=page.locator('section:has([data-invoice-search]) button:has-text("عرض المزيد")');
out.hasMore=await more.count();
if(out.hasMore){
  out.rowsBefore=await page.locator('section:has([data-invoice-search]) ul li').count();
  await more.click(); await page.waitForTimeout(250);
  out.rowsAfter=await page.locator('section:has([data-invoice-search]) ul li').count();
}
const secExp=page.locator('section', {has: page.locator('h2', {hasText:"أصناف قاربت على الانتهاء"})});
const mini=secExp.locator('button:has-text("عرض المزيد")');
out.miniMore=await mini.count();
if(out.miniMore){
  out.miniBefore=await secExp.locator('ul li').count();
  await mini.click(); await page.waitForTimeout(250);
  out.miniAfter=await secExp.locator('ul li').count();
}
out.errors1440=errs.length;
await ctx.close();

for(const w of [360,390,768,1024,1440]) for(const th of ["light","dark"]){
  const c=await b.newContext({viewport:{width:w,height:900}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  await login(c,"ar");
  const p=await c.newPage(); const e=[]; p.on("console",m=>{if(m.type()==="error")e.push(m.text());});
  await p.goto(`${B}/ar/today`,{waitUntil:"networkidle"});
  await p.evaluate(async()=>{for(let i=0;i<14;i++){window.scrollBy(0,700);await new Promise(r=>setTimeout(r,110));}});
  await p.waitForTimeout(400);
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    kpiRows:[...new Set([...document.querySelectorAll(".stat")].map(c=>Math.round(c.getBoundingClientRect().y)))].length,
    clip:[...document.querySelectorAll(".stat div.mt-1")].filter(x=>x.scrollWidth>x.clientWidth+1).length,
    hidden:[...document.querySelectorAll("[data-reveal]")].filter(x=>getComputedStyle(x).opacity!=="1").length,
    tiles:[...document.querySelectorAll("[data-need]")].length}));
  out[`${w}-${th}`]={...m,errors:e.length};
  if(w===390&&th==="light") await p.screenshot({path:"/downloads/shots/L-390-light.png",fullPage:true});
  if(w===390&&th==="dark") await p.screenshot({path:"/downloads/shots/L-390-dark.png",fullPage:true});
  if(w===1440&&th==="light") await p.screenshot({path:"/downloads/shots/L-1440-light.png",fullPage:true});
  if(w===1440&&th==="dark") await p.screenshot({path:"/downloads/shots/L-1440-dark.png",fullPage:true});
  await c.close();
}

for(const th of ["light","dark"]){
  const c=await b.newContext({viewport:{width:390,height:844}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  await login(c,"en");
  const p=await c.newPage(); const e=[]; p.on("console",m=>{if(m.type()==="error")e.push(m.text());});
  await p.goto(`${B}/en/today`,{waitUntil:"networkidle"});
  await p.evaluate(async()=>{for(let i=0;i<14;i++){window.scrollBy(0,700);await new Promise(r=>setTimeout(r,110));}});
  await p.waitForTimeout(400);
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    kpiRows:[...new Set([...document.querySelectorAll(".stat")].map(c=>Math.round(c.getBoundingClientRect().y)))].length,
    clip:[...document.querySelectorAll(".stat div.mt-1")].filter(x=>x.scrollWidth>x.clientWidth+1).length,
    dir:document.documentElement.dir,
    hidden:[...document.querySelectorAll("[data-reveal]")].filter(x=>getComputedStyle(x).opacity!=="1").length}));
  out[`en-390-${th}`]={...m,errors:e.length};
  await p.screenshot({path:`/downloads/shots/L-en-390-${th}.png`,fullPage:true});
  await c.close();
}
console.log(JSON.stringify(out,null,1));
await b.close();
