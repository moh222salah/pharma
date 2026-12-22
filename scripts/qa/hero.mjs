import { chromium } from "@playwright/test";
const b=await chromium.launch();
for (const theme of ["day","night"]){
  for (const w of [1440,390]){ const ctx=await b.newContext({viewport:{width:w,height:w===390?844:900},deviceScaleFactor:w===390?2:1.5});
  await ctx.addInitScript(t=>{try{localStorage.setItem("pharma-theme",t)}catch{}}, theme==="night"?"dark":"light");
  const p=await ctx.newPage(); const errs=[];
  p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,80))});
  await p.goto("http://localhost:3100/ar/login");
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1600);
  await p.screenshot({path:`/downloads/shots/hero-${theme}-${w}.png`});
  const d=await p.evaluate(()=>{
    const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2])};
    const ratio=(a,b)=>{const L1=lum(a),L2=lum(b);return +(((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2))};
    const parse=s=>s.match(/\d+/g).slice(0,3).map(Number);
    const hero=document.querySelector('[data-hero="dashboard"]');
    // the effective background under the hero text: sample the gradient's darkest stop and its top light
    const pairs=[];
    hero.querySelectorAll('h1, .hero-dash-sub, .hero-dash-fig-label, .hero-dash-fig-value, .hero-dash-eyebrow, .hero-dash-action').forEach(el=>{
      const cs=getComputedStyle(el); const fg=parse(cs.color);
      pairs.push({el:el.className||el.tagName, fg:cs.color, onDark:ratio(fg,[13,24,48]), onLight:ratio(fg,[30,58,138])});
    });
    return {pairs, heroText:hero.innerText.replace(/\n/g," | ").slice(0,140)};
  });
  console.log(theme, w, JSON.stringify({heroText:d.heroText}), "errors", errs.length);
}}
await b.close();
