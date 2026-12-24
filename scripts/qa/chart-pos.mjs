import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
async function st(e,pw){const c=await b.newContext({viewport:{width:1280,height:900}});const p=await c.newPage();
 await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
 await p.getByLabel("البريد الإلكتروني").fill(e); await p.getByLabel("كلمة المرور").fill(pw);
 await p.getByRole("button",{name:"تسجيل الدخول"}).click();
 await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
 const s=await c.storageState(); await c.close(); return s;}
const own=await st("p0.owner@pharma.local",OWN), cash=await st("p0.cashier@pharma.local",CASH);
// chart, dark 1440
{
 const c=await b.newContext({viewport:{width:1440,height:1000},storageState:own});
 await c.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
 const p=await c.newPage();
 await p.goto(`${B}/ar/today`,{waitUntil:"networkidle"}); await p.waitForTimeout(1500);
 const m=await p.evaluate(()=>{const bars=[...document.querySelectorAll(".col-bar")];
   return {bars:bars.length, heights:bars.map(x=>Math.round(x.getBoundingClientRect().height)),
     chartBox:(()=>{const el=[...document.querySelectorAll("section")].find(s=>s.textContent.includes("المبيعات بالساعة"));
       const r=el?.getBoundingClientRect(); return r?{w:Math.round(r.width),h:Math.round(r.height)}:null})()};});
 log("chart-dark",m);
 const el=p.locator("section", {hasText:"المبيعات بالساعة"}).first();
 await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
 const box=await el.boundingBox();
 await p.screenshot({path:"/downloads/shots/chart-dark-1440.png",clip:{x:box.x,y:box.y,width:Math.min(box.width,900),height:Math.min(box.height,420)}});
 await c.close();
}
// product tiles, light 1440 and dark 393
for(const [w,th] of [[1440,"light"],[393,"dark"]]){
 const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:cash});
 await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
 const p=await c.newPage();
 await p.goto(`${B}/ar/pos`,{waitUntil:"networkidle"}); await p.waitForTimeout(1200);
 const m=await p.evaluate(()=>({covers:document.querySelectorAll("[data-form-cover]").length,
   words:[...document.querySelectorAll(".pos-cover-word")].slice(0,4).map(e=>e.textContent),
   ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth}));
 log(`pos-${w}-${th}`,m);
 await p.screenshot({path:`/downloads/shots/pos-cover-${w}-${th}.png`,fullPage:w<500});
 await c.close();
}
await b.close();
