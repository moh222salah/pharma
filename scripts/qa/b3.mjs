import { chromium } from "@playwright/test";
const BASE="http://127.0.0.1:3100", OUT="/downloads/shots";
const b=await chromium.launch(); const errors=[];
for (const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  const p=await ctx.newPage();
  p.on("console",m=>{if(m.type()==="error")errors.push(`${w}:${m.text().slice(0,100)}`)});
  p.on("pageerror",e=>errors.push(`${w}:${String(e).slice(0,100)}`));
  await p.goto(BASE+"/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/);
  for (const r of ["products","customers"]){
    await p.goto(`${BASE}/ar/${r}`); await p.waitForTimeout(1500);
    await p.screenshot({path:`${OUT}/scr-${r}-${w}.png`});
    const m=await p.evaluate(()=>{
      const de=document.documentElement;
      const over=[...document.querySelectorAll("div,section,table,ul,header")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).slice(0,3).map(e=>({c:e.className.toString().slice(0,30),sw:e.scrollWidth,cw:e.clientWidth}));
      const ths=[...document.querySelectorAll("thead th")].map(t=>t.innerText.trim());
      const row1=[...(document.querySelectorAll("tbody tr")[0]?.children||[])].map(td=>td.innerText.replace(/\n/g,"/").slice(0,28));
      const cards=[...document.querySelectorAll(".card")].slice(0,5).map(c=>({txt:c.innerText.replace(/\n/g," | ").slice(0,70), svg:c.querySelectorAll("svg").length}));
      const btns=[...document.querySelectorAll("main button,main a")].map(b=>(b.innerText||b.getAttribute("aria-label")||"").trim()).filter(Boolean).slice(0,12);
      return {docOverflow:de.scrollWidth-de.clientWidth, over, ths, row1, cards, btns};
    });
    console.log(r, w, JSON.stringify(m,null,0));
  }
}
console.log("errors", errors.length, errors.slice(0,2));
await b.close();
