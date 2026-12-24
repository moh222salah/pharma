import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS;
const b=await chromium.launch(); const c=await b.newContext(); const p=await c.newPage();
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(OWN);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
const list=await (await p.request.get(`${B}/api/products`)).json();
const mine=(list.products||[]).filter(x=>String(x.sku).startsWith("QA-IMP-"));
console.log("found", mine.map(x=>x.sku));
for(const x of mine){
  const r=await p.request.patch(`${B}/api/products?id=${x.id}`,{data:{id:x.id,active:false}});
  console.log(x.sku,"patch",r.status(),(await r.text()).slice(0,80));
}
await b.close();
