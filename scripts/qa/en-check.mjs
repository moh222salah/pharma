import { chromium, devices } from "playwright";
const BASE="https://pharma-phi-three.vercel.app"; const PASS=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:900},storageState:undefined});
const page=await ctx.newPage();
const errs=[]; page.on("console",m=>{if(m.type()==="error")errs.push(m.text());});
await page.goto(`${BASE}/en/login`,{waitUntil:"domcontentloaded"});
await page.getByLabel(/Email|البريد الإلكتروني/).fill("p0.owner@pharma.local");
await page.getByLabel(/Password|كلمة المرور/).fill(PASS);
await page.getByRole("button",{name:/Sign in|Log in/i}).click();
await page.waitForURL(/\/en\/(today|pos|shifts)/,{timeout:45000}).catch(()=>console.log("login url:",page.url()));
await page.goto(`${BASE}/en/today`,{waitUntil:"networkidle"});
await page.waitForTimeout(1200);
const m=await page.evaluate(()=>({
  needs:[...document.querySelectorAll("[data-need]")].map(e=>e.getAttribute("data-need")+":"+e.getAttribute("data-count")),
  kpiRows:[...new Set([...document.querySelectorAll(".stat")].map(c=>Math.round(c.getBoundingClientRect().y)))].length,
  clip:[...document.querySelectorAll(".stat div.mt-1")].filter(e=>e.scrollWidth>e.clientWidth+1).length,
  ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
  dir:document.documentElement.dir}));
console.log("EN url:", page.url());
console.log("EN", JSON.stringify(m), "errors:", errs.length);
await page.screenshot({path:"/downloads/shots/live-rebuild-en-1440.png"});
await b.close();
