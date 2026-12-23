import { chromium, devices } from "playwright";
const BASE="https://pharma-phi-three.vercel.app"; const PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:2});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme",process.env.THEME||"light"));
const page=await ctx.newPage();
await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(PASS);
await page.getByRole("button",{name:"تسجيل الدخول"}).click();
await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:45000});
await page.goto(`${BASE}/ar/receipt/9de91836-0000-0000-0000-000000000000`,{waitUntil:"domcontentloaded"}).catch(()=>{});
// use a real id instead
const saleId=process.env.SALE_ID;
await page.goto(`${BASE}/ar/receipt/${saleId}`,{waitUntil:"networkidle"});
await page.waitForTimeout(900);
const m=await page.evaluate(()=>{
  const paper=document.querySelector(".receipt-paper");
  if(!paper) return {paper:false};
  const cs=getComputedStyle(paper);
  const lum=(c)=>{const [r,g,b]=c.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*r+.7152*g+.0722*b;};
  const ratio=(a,b)=>{const l1=lum(a),l2=lum(b);return +(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)).toFixed(2));};
  return {paper:true,bg:cs.backgroundColor,ink:cs.color,contrast:ratio(cs.color,cs.backgroundColor)};
});
console.log("receipt night:", JSON.stringify(m));
await page.screenshot({path:"/downloads/shots/live-receipt-dark-390.png"});
await page.goto(`${BASE}/ar/pos?branch_id=f3159e3b-efca-4fee-9d57-041eb22e2bb7`,{waitUntil:"networkidle"});
await page.getByTestId("pos-tab-all").click();
await page.waitForTimeout(1200);
const sku=await page.evaluate(()=>{const c=[...document.querySelectorAll('[data-testid^="pos-product-"]')].find(e=>{const p=e.querySelector("span.font-bold");return p&&!/^0/.test(p.textContent.replace(/[^0-9.]/g,""))});return c?c.getAttribute("data-testid"):null;});
console.log("chosen:",sku);
const card=sku?page.locator(`[data-testid="${sku}"]`):page.locator('[data-testid^="pos-product-"]').first();
await card.screenshot({path:"/downloads/shots/live-card-390.png"});
const chk=await page.evaluate(()=>({
  expiry:/قريب الانتهاء/.test(document.body.innerText),
  cutPrices:[...document.querySelectorAll('[data-testid^="pos-product-"]')].filter(c=>{const p=c.querySelector("span.font-bold");return p&&p.scrollWidth>p.clientWidth+1;}).length,
  tiles:[...document.querySelectorAll(".pos-art")].slice(0,3).map(e=>getComputedStyle(e).backgroundImage.slice(0,60)),
}));
console.log("card:", JSON.stringify(chk));
await b.close();
