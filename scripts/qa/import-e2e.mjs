import { chromium } from "playwright";
const B="http://localhost:3100", OWN=process.env.P0_OWNER_PASS;
const out={};
const b=await chromium.launch();

async function ctxFor(w, th){
  const c=await b.newContext({viewport:{width:w,height:w===390?844:900}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage();
  const errs=[]; p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,120));});
  await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
  await p.getByLabel("كلمة المرور").fill(OWN);
  await p.getByRole("button",{name:"تسجيل الدخول"}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  return {c,p,errs};
}

// ---- error path: the delivered file itself, with one broken row
for(const [w,th] of [[1440,"light"],[390,"dark"]]){
  const {c,p,errs}=await ctxFor(w,th);
  await p.goto(`${B}/ar/import`,{waitUntil:"networkidle"});
  await p.locator('[data-import-file]').setInputFiles("/tmp/broken.xlsx");
  await p.locator('[data-import-dry]').click();
  await p.locator('[data-import-errors]').waitFor({timeout:20000});
  const rows=await p.locator('[data-import-errors] tbody tr').evaluateAll(trs=>trs.map(t=>[...t.querySelectorAll("td")].map(td=>td.innerText.trim()).join(" | ")));
  const state=await p.locator('[data-import-result]').getAttribute('data-import-result');
  const commitVisible=await p.locator('[data-import-commit]').count();
  const ovf=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  out[`err-${w}-${th}`]={state,commitVisible,ovf,rows:rows.slice(0,6),count:rows.length,errors:errs.length};
  await p.locator('[data-import-result]').scrollIntoViewIfNeeded();
  await p.screenshot({path:`/downloads/shots/imp-err-${w}-${th}.png`,fullPage:w===390});
  await c.close();
}

// ---- success path: a scratch copy on the test branch
const {c,p,errs}=await ctxFor(1440,"light");
await p.goto(`${B}/ar/import`,{waitUntil:"networkidle"});
await p.locator('[data-import-file]').setInputFiles("/tmp/scratch.xlsx");
await p.locator('[data-import-dry]').click();
await p.locator('[data-import-result]').waitFor({timeout:20000});
out.dryState=await p.locator('[data-import-result]').getAttribute('data-import-result');
out.dryCounts=await p.locator('[data-import-result] dl dd').evaluateAll(ds=>ds.map(d=>d.innerText.trim()));
await p.screenshot({path:"/downloads/shots/imp-dry-1440-light.png"});
await p.locator('[data-import-commit]').click();
await p.locator('[data-import-done]').waitFor({timeout:25000});
out.after=await p.locator('[data-import-done] .tabular-nums').innerText();
out.errors=errs.length;
await p.screenshot({path:"/downloads/shots/imp-done-1440-light.png"});
// 390 dark frames of the same screens, for the report
await c.close();
const {c:c2,p:p2}=await ctxFor(390,"dark");
await p2.goto(`${B}/ar/import`,{waitUntil:"networkidle"});
await p2.locator('[data-import-file]').setInputFiles("/tmp/scratch.xlsx");
await p2.locator('[data-import-dry]').click();
await p2.locator('[data-import-result]').waitFor({timeout:20000});
out.ovf390=await p2.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
await p2.screenshot({path:"/downloads/shots/imp-clean-390-dark.png",fullPage:true});
await c2.close();
console.log(JSON.stringify(out,null,1));
await b.close();
