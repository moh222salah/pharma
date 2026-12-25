import { chromium } from "playwright";
const B="http://localhost:3100"; const out={};
const br=await chromium.launch();
for (const [w,h] of [[1440,900],[393,852]]) {
  const ctx=await br.newContext({viewport:{width:w,height:h},locale:"ar-EG"});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
  const p=await ctx.newPage();
  await p.goto(B+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("tmpqa@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.TMP_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!String(u).includes("login"),{timeout:30000});
  await p.goto(B+"/ar/pos"); await p.waitForTimeout(1500);
  out[`${w}-pos`]=await p.evaluate(()=>({
    badge: !!document.querySelector('[data-testid^="pos-near-expiry-"]'),
    badgeText: document.querySelector('[data-testid^="pos-near-expiry-"]')?.textContent?.trim(),
    ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth,
  }));
  await p.screenshot({path:`/downloads/shots/NX-pos-${w}.png`});
  for (const [path,name] of [["/ar/sales","sales"],["/ar/shifts","shifts"]]) {
    await p.goto(B+path); await p.waitForTimeout(1200);
    out[`${w}-${name}`]=await p.evaluate(()=>({
      rows: document.querySelectorAll("tbody tr").length,
      keys: (document.body.innerText.match(/\b[a-z][a-z0-9]*(_[a-z0-9]+)+\b/g)||[]).slice(0,4),
      ovf: document.documentElement.scrollWidth-document.documentElement.clientWidth,
      head: document.body.innerText.replace(/\n+/g," | ").slice(0,160),
    }));
    await p.screenshot({path:`/downloads/shots/SS-${name}-${w}.png`});
  }
  await ctx.close();
}
await br.close();
console.log(JSON.stringify(out,null,1));
