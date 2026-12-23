import { chromium, devices } from "playwright";
const BASE="http://127.0.0.1:3100"; const PASS=process.env.CASH_PASS; const SALE=process.env.SALE_ID;
const b=await chromium.launch();
// receipt page in night mode
{
  const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:2});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
  const page=await ctx.newPage();
  await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
  await page.getByRole("button",{name:"تسجيل الدخول"}).click();
  await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
  await page.goto(`${BASE}/ar/receipt/${SALE}`,{waitUntil:"networkidle"});
  await page.waitForTimeout(700);
  const m=await page.evaluate(()=>({theme:document.documentElement.getAttribute("data-theme"),bodyBg:getComputedStyle(document.body).backgroundColor}));
  console.log("receipt page:", JSON.stringify(m));
  await page.screenshot({path:"/downloads/shots/night-receiptpage-390.png"});
  await ctx.close();
}
// till modal in night mode, as the cashier on a stocked branch
{
  const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:2});
  await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
  const page=await ctx.newPage();
  await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
  await page.getByLabel("البريد الإلكتروني").fill("p0.cashier@pharma.local");
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button",{name:"تسجيل الدخول"}).click();
  await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
  const boot=await (await page.request.get(`${BASE}/api/bootstrap`)).json();
  await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: boot.branch_id, opening_cash: 50 } }).catch(()=>{});
  await page.goto(`${BASE}/ar/pos`,{waitUntil:"networkidle"});
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(1000);
  await page.locator('[data-testid^="pos-product-"]').nth(2).click();
  await page.waitForTimeout(700);
  console.log("cart:", await page.getByTestId("pos-bar-count").textContent().catch(()=>"none"));
  await page.getByTestId("pos-open-cart").click();
  await page.waitForTimeout(700);
  const complete=page.getByTestId("pos-complete-sheet");
  await complete.click({timeout:8000}).catch(e=>console.log("complete err", e.message.slice(0,60)));
  await page.waitForTimeout(2500);
  const has=await page.getByTestId("receipt").count();
  if(!has) console.log("body:", (await page.locator("body").innerText()).slice(0,200).replace(/\n/g," | "));
  console.log("modal:", has);
  if(has){
    const m=await page.evaluate(()=>{const p=document.querySelector(".receipt-paper");const cs=getComputedStyle(p);
      const lum=(c)=>{const [r,g,b]=c.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*r+.7152*g+.0722*b;};
      const ratio=(a,b)=>{const l1=lum(a),l2=lum(b);return +(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)).toFixed(2));};
      return {paper:cs.backgroundColor,ink:cs.color,contrast:ratio(cs.color,cs.backgroundColor),modalBg:getComputedStyle(document.querySelector(".receipt-paper").closest(".bg-surface")).backgroundColor};});
    console.log("modal paper:", JSON.stringify(m));
    await page.screenshot({path:"/downloads/shots/night-modal-390.png"});
  } else {
    await page.screenshot({path:"/downloads/shots/night-modal-390.png"});
  }
  await ctx.close();
}
await b.close();
