import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", OWN=process.env.P0_OWNER_PASS;
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:1440,height:900}});
const p=await c.newPage();
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(OWN);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
for(let i=0;i<12;i++){ await p.waitForTimeout(2000); if(!p.url().includes("/login")) break; }
console.log("url after login:", p.url());
if(!p.url().includes("/login")){
  await p.goto(`${B}/ar/import`,{waitUntil:"domcontentloaded"});
  await p.locator('[data-import-file]').setInputFiles("/tmp/broken.xlsx");
  await p.locator('[data-import-dry]').click();
  await p.locator('[data-import-errors]').waitFor({timeout:25000});
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    errs:document.querySelectorAll("[data-import-errors] tbody tr").length,
    commit:document.querySelectorAll("[data-import-commit]").length}));
  console.log("LIVE1440", JSON.stringify(m));
  await p.screenshot({path:"/downloads/shots/L-imp-1440-light.png",fullPage:true});
} else { console.log("body:", (await p.locator("body").innerText()).slice(0,200).replace(/\n+/g," | ")); }
await b.close();
