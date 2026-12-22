import { chromium } from "@playwright/test";
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
const p=await ctx.newPage();
await p.goto("http://localhost:3100/ar/login");
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(/\/ar\/today/); await p.waitForTimeout(1500);
const before=await p.evaluate(()=>document.querySelector('[data-testid="connection-dot"]')?.getAttribute('data-online'));
// the server stops answering the heartbeat
await p.route("**/api/health", r=>r.abort());
await p.evaluate(()=>window.dispatchEvent(new Event('offline')));
await p.waitForTimeout(1200);
const after=await p.evaluate(()=>({
  online:document.querySelector('[data-testid="connection-dot"]')?.getAttribute('data-online'),
  label:document.querySelector('[data-testid="connection-label"]')?.textContent,
  ring:!!document.querySelector('.conn-ring'),
  color:getComputedStyle(document.querySelector('[data-testid="connection-dot"] span:last-of-type')).backgroundColor
}));
await p.screenshot({path:"/downloads/shots/hdr2-offline-390.png"});
console.log(JSON.stringify({before, after}));
await b.close();
