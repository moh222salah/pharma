import { chromium } from "playwright";
const B="http://localhost:3100"; const br=await chromium.launch();
const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
const p=await ctx.newPage();
await p.goto(B+"/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("tmpqa@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.TMP_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
const out=await p.evaluate(async ()=>{
  const boot = await (await fetch("/api/bootstrap")).json();
  const item = boot.products[0];
  const rows = [{ barcode: item.barcode ?? "", product: item.name_ar, batch_no:"OPEN-1", quantity:"7", cost:"12.50", expiry:"" }];
  const dry = await (await fetch("/api/stock/import",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({rows})})).json();
  const commit = await (await fetch("/api/stock/import",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({rows, commit:true})})).json();
  return { product: item.name_ar, dry: {accepted:dry.accepted, rejected:dry.rejected}, commit: {accepted:commit.accepted, rejected:commit.rejected} };
});
console.log(JSON.stringify(out));
await br.close();
