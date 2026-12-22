import { chromium, devices } from "playwright";
const BASE="http://127.0.0.1:3100"; const PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
for (const [w,dsf] of [[390,2]]) {
  const phone = w < 768;
  const ctx=await b.newContext({viewport:{width:w,height:phone?844:900},isMobile:phone,hasTouch:phone,deviceScaleFactor:dsf});
  const page=await ctx.newPage();
  await page.goto(`${BASE}/ar/login`,{waitUntil:"domcontentloaded"});
  await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await page.getByLabel("كلمة المرور").fill(PASS);
  await page.getByRole("button",{name:"تسجيل الدخول"}).click();
  await page.waitForURL(/\/ar\/(today|pos|shifts)/,{timeout:30000});
  await page.goto(`${BASE}/ar/pos`,{waitUntil:"networkidle"});
  await page.getByTestId("pos-tab-all").click();
  await page.waitForTimeout(700);
  const card=page.locator('[data-testid^="pos-product-"]').filter({hasText:"فيتامين د 50000"}).first();
  await card.screenshot({path:`/downloads/q-longest-${w}.png`});
  await ctx.close();
}
await b.close();
