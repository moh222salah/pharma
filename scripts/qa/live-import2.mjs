import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", OWN=process.env.P0_OWNER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
const base=await b.newContext({viewport:{width:1280,height:900}});
const lp=await base.newPage();
await lp.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await lp.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await lp.getByLabel("كلمة المرور").fill(OWN);
await lp.getByRole("button",{name:"تسجيل الدخول"}).click();
await lp.waitForURL(u=>!u.pathname.includes("/login"),{timeout:60000});
const state=await base.storageState(); await base.close();
log("login","ok");
for(const [w,th] of [[390,"light"],[390,"dark"],[1440,"light"],[1440,"dark"]]){
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900},storageState:state});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,100));});
  await p.goto(`${B}/ar/import`,{waitUntil:"networkidle"});
  await p.locator('[data-import-file]').setInputFiles("/tmp/broken.xlsx");
  await p.locator('[data-import-dry]').click();
  await p.locator('[data-import-errors]').waitFor({timeout:25000});
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    errs:document.querySelectorAll("[data-import-errors] tbody tr").length,
    commit:document.querySelectorAll("[data-import-commit]").length}));
  log(`live-${w}-${th}`,{...m,consoleErrors:errs.length});
  await p.locator('[data-import-result]').scrollIntoViewIfNeeded();
  await p.screenshot({path:`/downloads/shots/L-imp-${w}-${th}.png`,fullPage:w===390});
  await c.close();
}
await b.close();
