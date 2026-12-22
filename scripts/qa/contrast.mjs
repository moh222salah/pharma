import { chromium } from "@playwright/test";
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1200);
const d=await p.evaluate(()=>{
  const cs=getComputedStyle(document.documentElement);
  const parse=s=>s.match(/\d+/g).slice(0,3).map(Number);
  const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};
  const ratio=(a,b)=>{const L1=lum(a),L2=lum(b);return ((Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05)).toFixed(2)};
  const accent=parse(cs.getPropertyValue('--accent'));
  const btn=document.querySelector('.btn-primary');
  const bcs=btn?getComputedStyle(btn):null;
  const side=document.querySelector('.side');
  const hero=document.querySelector('.hero');
  return {accent, accentHover:parse(cs.getPropertyValue('--accent-hover')),
    whiteOnAccent: ratio([255,255,255],accent),
    accentOnSoft: ratio(accent,parse(cs.getPropertyValue('--accent-soft'))),
    btnBg: bcs?bcs.backgroundColor:null, btnFg: bcs?bcs.color:null,
    sideBg: side?getComputedStyle(side).backgroundImage.slice(0,60):null,
    heroBg: hero?getComputedStyle(hero).backgroundImage.slice(0,60):null,
    ring: cs.getPropertyValue('--ring').trim(),
    oldGreen: [...document.querySelectorAll('*')].filter(e=>{const s=getComputedStyle(e);return /rgb\((18, 130, 104|15, 104, 85)\)/.test(s.backgroundColor+s.color)}).length};
});
console.log(JSON.stringify(d,null,1));
await b.close();
