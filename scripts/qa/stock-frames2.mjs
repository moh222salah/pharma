import { chromium } from "playwright";
const B="http://localhost:3100"; const out={};
const br=await chromium.launch();
for (const [w,h] of [[1440,900],[393,852]]) {
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
  const p=await ctx.newPage();
  await p.goto(B+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_CASHIER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
  for (const [path,name] of [["/ar/stock/movements","movements"],["/ar/stock/expiry","expiry"]]) {
    await p.goto(B+path); await p.waitForTimeout(1000);
    out[`${w}-${name}`]=await p.evaluate(()=>({
      rows: document.querySelectorAll("tbody tr").length,
      text: document.body.innerText.replace(/\n+/g," | ").slice(0,220),
      ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth,
      keys: (document.body.innerText.match(/\b[a-z][a-z0-9]*(_[a-z0-9]+)+\b/g)||[]).slice(0,5),
    }));
    await p.screenshot({path:`/downloads/shots/ST2-${name}-${w}.png`});
  }
  await ctx.close();
}
await br.close();
console.log(JSON.stringify(out,null,1));
