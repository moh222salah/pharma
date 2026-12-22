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
  await p.goto(BASE+"/ar/transfers"); await p.waitForTimeout(1600);
  await p.screenshot({path:`${OUT}/scr-transfers-${w}.png`});
  const m=await p.evaluate(()=>{
    const de=document.documentElement;
    const over=[...document.querySelectorAll("div,section,table,ul,header")].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0).slice(0,3).map(e=>({c:e.className.toString().slice(0,30),sw:e.scrollWidth,cw:e.clientWidth}));
    const ths=[...document.querySelectorAll("thead th")].map(t=>t.innerText.trim());
    const rows=[...document.querySelectorAll("tbody tr")].slice(0,2).map(r=>[...r.children].map(td=>td.innerText.replace(/\n/g,"/").slice(0,24)));
    const cards=[...document.querySelectorAll(".card")].slice(0,4).map(c=>({t:c.innerText.replace(/\n/g," | ").slice(0,80),svg:c.querySelectorAll("svg").length}));
    const labels=[...document.querySelectorAll("label,.label")].map(l=>l.innerText.trim()).slice(0,14);
    const btns=[...document.querySelectorAll("main button")].map(b=>(b.innerText||b.getAttribute("aria-label")||"").trim()).filter(Boolean).slice(0,10);
    return {docOverflow:de.scrollWidth-de.clientWidth, over, ths, rows, cards, labels, btns};
  });
  console.log("transfers", w, JSON.stringify(m));
}
console.log("errors", errors.length, errors.slice(0,2));
await b.close();
