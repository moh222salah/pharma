import { chromium } from "playwright";
const B="http://localhost:3100"; const out={};
const br=await chromium.launch(); const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const p=await ctx.newPage();
await p.goto(B+"/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("tmpqa@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.TMP_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
await p.goto(B+"/ar/stock"); await p.waitForTimeout(1200);
out.panel = await p.evaluate(()=>({ present: !!document.querySelector('[data-testid="opening-stock"]'), text: document.querySelector('[data-testid="opening-stock"]')?.innerText.slice(0,200).replace(/\n/g," | "), ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth }));
await p.screenshot({path:"/downloads/shots/OS-panel-1440.png"});
// a dry-run import with one good row and one broken row, through the real API
const dry = await p.evaluate(async ()=>{
  const rows = [
    { barcode:"", product:"", batch_no:"B1", quantity:"5", cost:"10", expiry:"" },
    { barcode:"", product:"", batch_no:"B2", quantity:"0", cost:"", expiry:"2027-01-01" },
  ];
  const res = await fetch("/api/stock/import",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({rows})});
  return { status: res.status, body: await res.json() };
});
out.dryRun = { status: dry.status, accepted: dry.body.accepted, rejected: dry.body.rejected, rows: dry.body.rows };
console.log(JSON.stringify(out,null,1));
await br.close();
