import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", OWN=process.env.P0_OWNER_PASS;
const b=await chromium.launch();
for(const th of ["light","dark"]){
  const c=await b.newContext({viewport:{width:390,height:844}});
  await c.addInitScript(t=>localStorage.setItem("pharma-theme",t),th);
  const p=await c.newPage();
  await p.goto(`${B}/en/login`,{waitUntil:"domcontentloaded"});
  await p.getByLabel(/Email/).fill("p0.owner@pharma.local");
  await p.getByLabel(/Password/).fill(OWN);
  await p.getByRole("button",{name:/Sign in|Log in/i}).click();
  await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:45000});
  await p.goto(`${B}/en/today`,{waitUntil:"networkidle"});
  await p.waitForTimeout(800);
  const box=await p.locator(".stat").first().boundingBox();
  const row=await p.locator(".stat").last().boundingBox();
  await p.screenshot({path:`/downloads/shots/L-en-cards-390-${th}.png`, clip:{x:0,y:box.y-10,width:390,height:row.y+row.height-box.y+20}});
  const m=await p.evaluate(()=>{const s=[...document.querySelectorAll(".stat")];
    return {labels:s.map(x=>x.querySelector("div").innerText), rows:new Set(s.map(x=>Math.round(x.getBoundingClientRect().y))).size,
      clip:s.filter(x=>x.scrollWidth>x.clientWidth+1).length, ovf:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      lineHeights:s.map(x=>{const l=x.querySelectorAll("div")[1]; return l?Math.round(l.getBoundingClientRect().height):0})};});
  console.log(th, JSON.stringify(m));
  await c.close();
}
await b.close();
