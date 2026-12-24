import { chromium } from "playwright";
const B="http://localhost:3100"; const br=await chromium.launch();
const ctx=await br.newContext({viewport:{width:1440,height:900},locale:"ar-EG"});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const p=await ctx.newPage(); await p.goto(B+"/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_CASHIER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
await p.goto(B+"/ar/pos"); await p.waitForTimeout(3000);
console.log(JSON.stringify(await p.evaluate(()=>{
  const pay=document.querySelector('[data-testid="pos-pay-open"]');
  const pane=pay.closest("aside"); const r=pane.getBoundingClientRect();
  const cs=getComputedStyle(pane);
  return {top:r.top,height:r.height,bottom:r.bottom,innerH:innerHeight,cls:pane.className.slice(0,200),h:cs.height,pos:cs.position,scrollY:window.scrollY, docH:document.documentElement.scrollHeight};
})));
await br.close();
