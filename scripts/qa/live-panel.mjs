import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
async function shot(w, th, locale, name){
  const c=await b.newContext({viewport:{width:w,height:w<500?844:900}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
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
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  await p.goto(`${B}/${locale}/today`,{waitUntil:"networkidle"});
  await p.waitForTimeout(600);
  const tile=p.locator('[data-need="expiring"]');
  await tile.scrollIntoViewIfNeeded();
  await tile.click();
  await p.waitForTimeout(450);
  const box=await p.locator('section:has([data-need])').boundingBox();
  await p.screenshot({path:`/downloads/shots/L-${name}.png`, clip:{x:0,y:Math.max(0,box.y-8),width:w,height:Math.min(box.height+16,1600)}});
  const m=await p.evaluate(()=>({ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    panel:!!document.querySelector("#needs-detail"),
    rows:document.querySelectorAll("#needs-detail a").length,
    search:!!document.querySelector("[data-invoice-search]"),
    count:document.querySelector("[data-invoice-count]")?.textContent}));
  console.log(name, JSON.stringify(m));
  await c.close();
}
await shot(390,"light","ar","panel-390-light");
await shot(390,"dark","ar","panel-390-dark");
await shot(1440,"dark","ar","panel-1440-dark");
await shot(390,"light","en","panel-en-390-light");
await b.close();
