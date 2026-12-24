import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", OWN=process.env.P0_OWNER_PASS, CASH=process.env.P0_CASHIER_PASS;
const b=await chromium.launch(); const out={};
const log=(k,v)=>{out[k]=v;console.log(k+": "+JSON.stringify(v));};
async function st(e,pw){const c=await b.newContext({viewport:{width:1280,height:900}});const p=await c.newPage();
 await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
 await p.getByLabel("البريد الإلكتروني").fill(e); await p.getByLabel("كلمة المرور").fill(pw);
 await p.getByRole("button",{name:"تسجيل الدخول"}).click();
 await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
 const s=await c.storageState(); await c.close(); return s;}
const own=await st("p0.owner@pharma.local",OWN), cash=await st("p0.cashier@pharma.local",CASH);
const lum=(c)=>{const [r,g,bl]=c;const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(bl)};
const ratio=(a,b)=>{const l1=lum(a),l2=lum(b);return +(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05))).toFixed(2)};
for(const [page,stt] of [["today",own],["pos",cash]]){
  for(const [w,th] of [[393,"dark"],[393,"light"],[1440,"dark"],[1440,"light"]]){
    const c=await b.newContext({viewport:{width:w,height:w<500?844:900},storageState:stt});
    await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
    const p=await c.newPage(); const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,60));});
    await p.goto(`${B}/ar/${page}`,{waitUntil:"networkidle"});
    if(page==="pos"){ const tiles=p.locator('[data-testid^="pos-product-"]'); for(let i=0;i<2;i++){await tiles.nth(i).click().catch(()=>{}); await p.waitForTimeout(200);} }
    await p.waitForTimeout(1200);
    const m=await p.evaluate(()=>{
      const cs=getComputedStyle(document.documentElement);
      const rgb=(k)=>cs.getPropertyValue(k).trim().split(" ").map(Number);
      const dock=document.querySelector(".dock");
      const lastCard=[...document.querySelectorAll(".card")].pop();
      return {ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
        ink:rgb("--ink"), surface:rgb("--surface"), muted:rgb("--muted"), accent:rgb("--accent"),
        dockFixed:dock?getComputedStyle(dock).position:null,
        dockCoversLast: dock&&lastCard ? (()=>{const d=dock.getBoundingClientRect(),l=lastCard.getBoundingClientRect();
          return l.bottom > d.top && l.top < d.bottom;})() : null,
        cats:["--cat-1","--cat-2","--cat-3","--cat-4","--cat-5","--cat-6"].map(k=>cs.getPropertyValue(k).trim())};});
    log(`${page}-${w}-${th}`,{...m, errors:errs.length,
      contrastInkOnSurface:ratio(m.ink,m.surface), contrastMutedOnSurface:ratio(m.muted,m.surface), contrastAccentOnSurface:ratio(m.accent,m.surface)});
    await p.screenshot({path:`/downloads/shots/FL-${page}-${w}-${th}.png`,fullPage:false});
    if(page==="today"&&th==="dark") await p.screenshot({path:`/downloads/shots/FL-${page}-${w}-${th}-full.png`,fullPage:true});
    await c.close();
  }
}
await b.close();
