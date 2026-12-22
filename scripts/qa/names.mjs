import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/);
for (const r of ["purchases","customers"]){
  await p.goto(`http://localhost:3100/ar/${r}`); await p.waitForTimeout(1400);
  const d=await p.evaluate(()=>({
    ths:[...document.querySelectorAll("thead th")].map(t=>t.innerText.trim()),
    stats:[...document.querySelectorAll(".card")].slice(0,4).map(c=>c.innerText.replace(/\n/g," | ")),
  }));
  console.log(r, JSON.stringify(d));
}
await b.close();
