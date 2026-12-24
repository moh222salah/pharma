import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const REASON="تقفيل آلي أثناء مراجعة الجودة — لم تُعدّ الدرج";
const SHIFTS=["33f1da2d-0f94-4261-9ddb-0d08a43be42d","41415918-e4e5-409e-9f97-5b6966c53f00"];
const out={}; const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const b=await chromium.launch();

async function login(ctx,email,pass){
  const p=await ctx.newPage();
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill(email);
  await p.getByLabel("كلمة المرور").fill(pass);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  return p;
}
const readShifts=async(p)=>({
  tiles:await p.locator(".stat").evaluateAll(els=>els.map(e=>e.innerText.replace(/\n+/g," | "))),
  rows:await p.locator('[data-table="shifts"] tbody tr').count().catch(()=>0),
  voided:await p.locator("[data-voided-shifts] li").count(),
  voidedText:await p.locator("[data-voided-shifts]").innerText().catch(()=>""),
});

// BEFORE, as the cashier whose branch it is
const cc=await b.newContext({viewport:{width:1440,height:900}});
const cp=await login(cc,"p0.cashier@pharma.local",CASH);
await cp.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
const before=await readShifts(cp);
log("beforeTiles",before.tiles);
await cp.screenshot({path:"/downloads/shots/void-before-1440.png",fullPage:true});
const home0=await (async()=>{await cp.goto(`${B}/ar/today`,{waitUntil:"networkidle"});return (await cp.locator("body").innerText()).match(/مبيعات اليوم[^\n]*\n?([^\n]*)/)?.[1]??null;})();
log("todaySalesBefore",home0);
await cc.close();

// void the two scripted closes, through the app's own route
const oc=await b.newContext({viewport:{width:1440,height:900}});
const op=await login(oc,"p0.owner@pharma.local",OWN);
for(const id of SHIFTS){
  const r=await op.request.post(`${B}/api/shifts`,{data:{action:"void", shift_id:id, reason:REASON}});
  log("void "+id.slice(0,8), {status:r.status(), body:(await r.text()).slice(0,80)});
}
await oc.close();

// AFTER, both widths and themes
for(const [w,th] of [[1440,"light"],[1440,"dark"],[390,"light"],[390,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await login(c,"p0.cashier@pharma.local",CASH);
  await p.goto(`${B}/ar/shifts`,{waitUntil:"networkidle"});
  await p.waitForTimeout(500);
  const after=await readShifts(p);
  const ovf=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  log(`after-${w}-${th}`,{tiles:after.tiles,voided:after.voided,ovf,voidedSnippet:after.voidedText.replace(/\s+/g," ").slice(0,160)});
  await p.screenshot({path:`/downloads/shots/void-after-${w}-${th}.png`,fullPage:w===390});
  if(w===1440&&th==="light"){
    await p.goto(`${B}/ar/today`,{waitUntil:"networkidle"});
    log("todaySalesAfter",(await p.locator("body").innerText()).match(/مبيعات اليوم[^\n]*\n?([^\n]*)/)?.[1]??null);
  }
  await c.close();
}
await b.close();
