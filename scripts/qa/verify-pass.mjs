import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app";
const CASH=process.env.P0_CASHIER_PASS, OWN=process.env.P0_OWNER_PASS;
const out={steps:[],vitals:{},a11y:{}};
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:900}});
const p=await ctx.newPage();
const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
const log=(k,v)=>{out.steps.push(`${k}: ${v}`);console.log(k+": "+v);};

async function login(locale,email,pass){
  await p.goto(`${B}/${locale}/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel(locale==="ar"?"البريد الإلكتروني":/Email/).fill(email);
  await p.getByLabel(locale==="ar"?"كلمة المرور":/Password/).fill(pass);
  await p.getByRole("button",{name:locale==="ar"?"تسجيل الدخول":/Sign in|Log in/i}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:60000});
}

// --- E2E as the cashier: open the till, sell, take cash, find the receipt, return it, close the shift
await login("ar","p0.cashier@pharma.local",CASH);
log("login","cashier ok at "+p.url());

await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const openBtn=p.getByRole("button",{name:/فتح وردية/}).first();
if(await openBtn.count()){
  await openBtn.click().catch(()=>{});
  await p.waitForTimeout(600);
  const cash=p.locator('input[aria-label]').first();
  if(await cash.count()) await cash.fill("0").catch(()=>{});
  const confirm=p.getByRole("button",{name:/فتح|تأكيد/}).last();
  await confirm.click().catch(()=>{});
  await p.waitForTimeout(1200);
  log("shift","opened");
} else {
  log("shift","already open (no open-shift button)");
}

await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"});
const first=p.locator('[data-testid^="pos-product-"]').first();
await first.waitFor({timeout:20000});
const sku=await first.getAttribute("data-testid");
await first.click();
await p.waitForTimeout(500);
const cartCount=await p.locator('[data-testid="pos-cart-count"]').innerText().catch(()=>"-");
const total=await p.locator('[data-testid="pos-total"]').innerText().catch(()=>"-");
log("cart",`added ${sku}, count=${cartCount}, total=${total}`);
await p.locator('[data-testid="pos-pay-cash"]').first().click().catch(async()=>{ await p.locator('[data-testid="pos-pay-cash"]').first().click({force:true}); });
await p.waitForTimeout(400);
const done=p.locator('[data-testid="pos-complete"]:visible').first();
await done.click();
await p.waitForTimeout(2500);
const body=await p.locator("body").innerText();
const receiptHref=await p.locator('a[href*="/receipt/"]').first().getAttribute("href").catch(()=>null);
log("sale",`completed=${!!receiptHref} href=${receiptHref}`);
const serialMatch=body.match(/#(\d{3,})/);
log("receipt",`serial=${serialMatch?serialMatch[1]:"-"}`);

// find the receipt on the sales screen
if(serialMatch){
  await p.goto(`${B}/ar/sales`,{waitUntil:"networkidle"});
  const box=p.locator('input[type="search"], input[placeholder]').first();
  if(await box.count()) await box.fill(serialMatch[1]);
  await p.waitForTimeout(900);
  const found=(await p.locator("body").innerText()).includes(serialMatch[1]);
  log("sales screen",`search ${serialMatch[1]} visible=${found}`);
}

// retire the test sale through the app's own returns route, with a stated reason
if(receiptHref){
  const saleId=receiptHref.split("/receipt/")[1].split("?")[0];
  const sale=await (await p.request.get(`${B}/api/sales?limit=1&sale_id=${saleId}`)).json().catch(()=>null);
  const line=(sale?.sales?.[0]?.lines ?? sale?.lines ?? [])[0];
  const res=await p.request.post(`${B}/api/returns`,{data:{
    client_id:`qa-verify-${Date.now()}`, sale_id:saleId,
    reason:"فاتورة اختبار من مراجعة الجودة — أُرجعت وأُعيدت للمخزون",
    lines: line ? [{sale_line_id: line.id, qty: line.qty}] : undefined,
  }});
  log("return",`status=${res.status()} body=${(await res.text()).slice(0,120)}`);
}

// close the shift with the counted cash the screen expects
await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const counted=p.locator('[data-testid="shift-counted"]').first();
if(await counted.count()){
  const expected=await p.locator("body").innerText();
  const m=expected.match(/(?:المتوقع|expected)[^\d]{0,20}([\d,]+\.?\d*)/i);
  await counted.fill(m?m[1].replace(/,/g,""):"0");
  await p.locator('[data-testid="shift-close"]').first().click();
  await p.waitForTimeout(1800);
  log("shift","closed with counted="+(m?m[1]:"0"));
} else log("shift","no close panel visible");
log("console errors (flow)",errs.length);
await ctx.close();

if(process.env.PERF!=="1"){console.log(JSON.stringify(out,null,1));await b.close();process.exit(0);}
// --- performance and accessibility at 390 and 1440, both themes
for(const w of [390,1440]) for(const th of ["light","dark"]){
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const pg=await c.newPage();
  await pg.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await pg.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await pg.getByLabel("كلمة المرور").fill(OWN);
  await pg.getByRole("button",{name:"تسجيل الدخول"}).click();
  await pg.waitForURL(u=>!u.pathname.includes("/login"),{timeout:60000});
  await pg.evaluate(()=>{window.__v={lcp:0,cls:0,shifts:[]};
    new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__v.lcp=Math.max(window.__v.lcp,e.startTime)}).observe({type:"largest-contentful-paint",buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) window.__v.cls+=e.value}).observe({type:"layout-shift",buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries()) window.__v.shifts.push(e.duration)}).observe({type:"long-animation-frame",buffered:true}).toString?.();
  }).catch(()=>{});
  const t0=Date.now();
  await pg.goto(`${B}/ar/today`,{waitUntil:"load"});
  await pg.waitForTimeout(2500);
  const v=await pg.evaluate(()=>{const n=performance.getEntriesByType("navigation")[0]||{};
    const fcp=performance.getEntriesByName("first-contentful-paint")[0];
    return {lcp:Math.round(window.__v?.lcp||0),cls:+(window.__v?.cls||0).toFixed(3),
      ttfb:Math.round(n.responseStart||0),dcl:Math.round(n.domContentLoadedEventEnd||0),load:Math.round(n.loadEventEnd||0),
      fcp:fcp?Math.round(fcp.startTime):null,longTasks:(window.__v?.shifts||[]).length};});
  // a real interaction, timed: one tap on a needs counter
  const t1=Date.now();
  await pg.locator('[data-need="expiring"]').click();
  await pg.locator("#needs-detail").waitFor({timeout:5000}).catch(()=>{});
  const interaction=Date.now()-t1;
  const a=await pg.evaluate(()=>{
    const named=e=>((e.getAttribute("aria-label")||e.getAttribute("title")||e.innerText||"").trim().length>0);
    const interactive=[...document.querySelectorAll("button,a[href],input,select,textarea")].filter(e=>e.offsetParent!==null);
    const unnamed=interactive.filter(e=>!named(e)&&!e.getAttribute("aria-labelledby")&&!(e.id&&document.querySelector(`label[for="${e.id}"]`))&&!e.closest("label"));
    const imgs=[...document.querySelectorAll("img")];
    return {interactive:interactive.length,unnamed:unnamed.length,unnamedSample:unnamed.slice(0,3).map(e=>e.tagName+":"+e.className.slice(0,40)),
      imgs:imgs.length,imgsNoAlt:imgs.filter(i=>!i.hasAttribute("alt")).length,
      h1:document.querySelectorAll("h1").length,lang:document.documentElement.lang,dir:document.documentElement.dir,
      landmarks:document.querySelectorAll("main,nav,header,footer,aside").length};});
  out.vitals[`${w}-${th}`]={...v,interactionMs:interaction,totalMs:Date.now()-t0};
  out.a11y[`${w}-${th}`]=a;
  await c.close();
}
console.log(JSON.stringify(out,null,1));
await b.close();
