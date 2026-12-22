import { chromium } from "playwright";
const B="http://localhost:3100";
const br = await chromium.launch();
async function login(w){
  const p = await br.newPage({viewport:{width:w,height:900}});
  await p.goto(B+"/ar/login");
  await p.fill('input[name="email"]',"p0.owner@pharma.local");
  await p.fill('input[name="password"]',process.env.P0_OWNER_PASS);
  await p.click('button[type="submit"]');
  await p.waitForURL(/\/ar\/(today|pos)/,{timeout:20000});
  await p.waitForTimeout(1200);
  return p;
}
for (const w of [390,1440]) {
  const p = await login(w);
  const info = await p.evaluate(() => {
    const h = document.querySelector("header.app-header");
    const kids = [...h.children].map(c => {
      const r = c.getBoundingClientRect();
      const vis = getComputedStyle(c).display !== "none";
      return {x:Math.round(r.x), w:Math.round(r.width), vis, text:c.innerText.replace(/\n/g,"|").slice(0,60)};
    });
    const btns = [...h.querySelectorAll("button,a")].filter(b=>b.offsetParent!==null).map(b=>{
      const r=b.getBoundingClientRect();
      return {label:(b.getAttribute("aria-label")||b.innerText||"").trim().slice(0,30), x:Math.round(r.x), w:Math.round(r.width), h:Math.round(r.height)};
    });
    return {headerW:Math.round(h.getBoundingClientRect().width), kids, btns};
  });
  console.log(w, JSON.stringify(info,null,1));
  await p.close();
}
await br.close();
