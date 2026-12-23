import { chromium, devices } from "playwright";
const BASE="http://127.0.0.1:3100"; const PASS=process.env.P0_OWNER_PASS; const SALE=process.env.SALE_ID;
const b=await chromium.launch();
for (const theme of ["dark","light"]) {
  const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:2});
  await ctx.addInitScript((t)=>localStorage.setItem("pharma-theme",t), theme);
  const page=await ctx.newPage();
  await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button",{name:"تسجيل الدخول"}).click();
  await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
  await page.goto(`${BASE}/ar/receipt/${SALE}`,{waitUntil:"networkidle"});
  await page.waitForTimeout(800);
  const m=await page.evaluate(()=>{
    const paper=document.querySelector(".receipt-paper"); const cs=getComputedStyle(paper);
    const lum=(c)=>{const [r,g,b]=c.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*r+.7152*g+.0722*b;};
    const ratio=(a,b)=>{const l1=lum(a),l2=lum(b);return +(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)).toFixed(2));};
    return {bg:cs.backgroundColor,ink:cs.color,contrast:ratio(cs.color,cs.backgroundColor)};
  });
  console.log(theme, JSON.stringify(m));
  await page.screenshot({path:`/downloads/shots/receipt-${theme}-390.png`});
  await ctx.close();
}
await b.close();
