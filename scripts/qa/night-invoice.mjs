import { chromium, devices } from "playwright";
const BASE="http://127.0.0.1:3100"; const PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
const ctx=await b.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:2});
await ctx.addInitScript(()=>localStorage.setItem("pharma-theme","dark"));
const page=await ctx.newPage();
const errs=[]; page.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(PASS);
await page.getByRole("button",{name:"تسجيل الدخول"}).click();
await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
// a sale on the QA branch, so the modal is the real one
const boot=await (await page.request.get(`${BASE}/api/bootstrap`)).json();
const branches=await (await page.request.get(`${BASE}/api/branches`)).json();
const qa=(branches.branches||branches||[]).find(x=>x.is_test) || (branches.branches||[]).find(x=>x.code==="QA");
const br1=(branches.branches||[]).find(x=>x.code==="BR1");
const qaId=br1?.id || boot.branch_id;
await page.goto(`${BASE}/ar/pos?branch_id=${qaId}`,{waitUntil:"networkidle"});
await page.waitForTimeout(1200);
// open a shift on the test branch through the API, so the till can complete a sale
await page.request.post(`${BASE}/api/shifts`, { data: { action: "open", branch_id: qaId, opening_cash: 100 } }).catch(()=>{});
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.getByTestId("pos-tab-all").click().catch(()=>{});
await page.waitForTimeout(600);
const search=page.getByTestId("pos-search");
await search.fill("باراسيتامول");
await page.waitForTimeout(500);
await search.press("Enter");
await page.waitForTimeout(700);
console.log("bar count:", await page.getByTestId("pos-bar-count").textContent().catch(()=>"none"));
const cardsN=await page.locator('[data-testid^="pos-product-"]').count(); console.log("cards:", cardsN);
if(!cardsN){ await page.getByTestId("pos-search").fill(""); await page.waitForTimeout(500); await page.locator('[data-testid^="pos-product-"]').first().click(); await page.waitForTimeout(600); }
await page.getByTestId("pos-open-cart").click().catch(()=>{});
await page.waitForTimeout(700);
const done=page.getByTestId("pos-complete-sheet");
console.log("complete buttons:", await done.count());
await done.first().click({ timeout: 5000 }).catch((e)=>console.log("complete failed", e.message.slice(0,80)));
await page.waitForTimeout(2500);
const modal=page.getByTestId("receipt");
const hasModal=await modal.count();
if(hasModal){
  const m=await page.evaluate(()=>{
    const paper=document.querySelector(".receipt-paper");
    const r=document.querySelector(".receipt");
    const cs=getComputedStyle(paper), rs=getComputedStyle(r);
    const lum=(c)=>{const [r_,g_,b_]=c.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*r_+.7152*g_+.0722*b_;};
    const ratio=(a,b)=>{const l1=lum(a),l2=lum(b);return +(((Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)).toFixed(2));};
    return {paperBg:cs.backgroundColor,paperInk:cs.color,receiptInk:rs.color,contrast:ratio(cs.color,cs.backgroundColor)};
  });
  console.log("MODAL", JSON.stringify(m));
  await page.screenshot({path:"/downloads/shots/night-invoice-390.png"});
} else {
  console.log("NO MODAL");
  await page.screenshot({path:"/downloads/shots/night-invoice-390.png"});
}
console.log("errors:", errs.length);
await b.close();
