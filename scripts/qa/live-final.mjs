import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", PASS=process.env.P0_OWNER_PASS;
const out={};
const b=await chromium.launch();
async function state(locale){
  const c=await b.newContext({viewport:{width:1280,height:900}});
  const p=await c.newPage();
  await p.goto(`${B}/${locale}/login`,{waitUntil:"domcontentloaded"});
  if(locale==="ar"){
    await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
    await p.getByLabel("كلمة المرور").fill(PASS);
    await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  } else {
    await p.getByLabel(/Email/).fill("p0.owner@pharma.local");
    await p.getByLabel(/Password/).fill(PASS);
    await p.getByRole("button",{name:/Sign in|Log in/i}).click();
  }
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:60000});
  const s=await c.storageState(); await c.close(); return s;
}
const ar=await state("ar");
const en=await state("en");

async function open(w,th,locale,ss){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:ss});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage(); const e=[]; p.on("console",m=>{if(m.type()==="error")e.push(m.text());});
  await p.goto(`${B}/${locale}/today`,{waitUntil:"networkidle"});
  await p.evaluate(async()=>{for(let i=0;i<14;i++){window.scrollBy(0,700);await new Promise(r=>setTimeout(r,110));}});
  await p.waitForTimeout(400);
  return {c,p,e};
}

for(const w of [360,390,768,1024,1440]) for(const th of ["light","dark"]){
  const {c,p,e}=await open(w,th,"ar",ar);
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    kpiRows:[...new Set([...document.querySelectorAll(".stat")].map(x=>Math.round(x.getBoundingClientRect().y)))].length,
    clip:[...document.querySelectorAll(".stat div.mt-1")].filter(x=>x.scrollWidth>x.clientWidth+1).length,
    hidden:[...document.querySelectorAll("[data-reveal]")].filter(x=>getComputedStyle(x).opacity!=="1").length,
    tiles:document.querySelectorAll("[data-need]").length}));
  out[`ar-${w}-${th}`]={...m,errors:e.length};
  if(w===390&&th==="light") await p.screenshot({path:"/downloads/shots/L-390-light.png",fullPage:true});
  if(w===390&&th==="dark") await p.screenshot({path:"/downloads/shots/L-390-dark.png",fullPage:true});
  if(w===1440&&th==="light") await p.screenshot({path:"/downloads/shots/L-1440-light.png",fullPage:true});
  if(w===1440&&th==="dark") await p.screenshot({path:"/downloads/shots/L-1440-dark.png",fullPage:true});
  await c.close();
}

for(const th of ["light","dark"]){
  const {c,p,e}=await open(390,th,"en",en);
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    kpiRows:[...new Set([...document.querySelectorAll(".stat")].map(x=>Math.round(x.getBoundingClientRect().y)))].length,
    clip:[...document.querySelectorAll(".stat div.mt-1")].filter(x=>x.scrollWidth>x.clientWidth+1).length,
    hidden:[...document.querySelectorAll("[data-reveal]")].filter(x=>getComputedStyle(x).opacity!=="1").length,
    dir:document.documentElement.dir}));
  out[`en-390-${th}`]={...m,errors:e.length};
  await p.screenshot({path:`/downloads/shots/L-en-390-${th}.png`,fullPage:true});
  await c.close();
}

// the panel open, framed, at both widths
for(const [w,th,locale,ss,name] of [[390,"light","ar",ar,"L-panel-390-light"],[390,"dark","ar",ar,"L-panel-390-dark"],[1440,"dark","ar",ar,"L-panel-1440-dark"],[390,"light","en",en,"L-panel-en-390-light"]]){
  const {c,p}=await open(w,th,locale,ss);
  const tile=p.locator('[data-need="expiring"]');
  await tile.scrollIntoViewIfNeeded(); await tile.click(); await p.waitForTimeout(450);
  const box=await p.locator('section:has([data-need])').boundingBox();
  await p.screenshot({path:`/downloads/shots/${name}.png`, clip:{x:0,y:Math.max(0,box.y-8),width:w,height:Math.min(box.height+16,1600)}});
  const m=await p.evaluate(()=>({panel:!!document.querySelector("#needs-detail"),rows:document.querySelectorAll("#needs-detail a").length,url:location.pathname,
    count:document.querySelector("[data-invoice-count]")?.textContent}));
  out[name]=m;
  await c.close();
}
console.log(JSON.stringify(out,null,1));
await b.close();
