import { chromium } from "playwright";
const B="https://pharma-phi-three.vercel.app", CASH=process.env.P0_OWNER_PASS;
const b=await chromium.launch(); const c=await b.newContext(); const p=await c.newPage();
await p.goto(`${B}/ar/login`,{waitUntil:"domcontentloaded"});
await p.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await p.getByLabel("كلمة المرور").fill(CASH);
await p.getByRole("button",{name:"تسجيل الدخول"}).click();
await p.waitForURL(u=>!u.pathname.includes("/login"),{timeout:60000});
const list=await (await p.request.get(`${B}/api/sales?limit=8`)).json();
const mine=(list.sales||[]).filter(s=>s.total==="68.00" && s.status==="completed" && !s.created_offline);
console.log("candidates:", mine.map(s=>s.id.slice(0,8)+" "+s.created_at).join(", "));
for(const s of mine){
  const d=await (await p.request.get(`${B}/api/sales?limit=1&sale_id=${s.id}`)).json();
  console.log("detail keys:", Object.keys(d).join(","), JSON.stringify(d).slice(0,300));
  const sale=d.sales?.[0]||d.sale||d;
  const lines=sale.lines||[];
  const body={client_id:`qa-verify-${Date.now()}`, sale_id:s.id,
    reason:"فاتورة اختبار من مراجعة الجودة — أُرجعت وأُعيدت للمخزون",
    lines: lines.length?lines.map(l=>({sale_line_id:l.id, qty:l.qty})):undefined};
  const r=await p.request.post(`${B}/api/returns`,{data:body});
  console.log("return", s.id.slice(0,8), "lines:", lines.length, "status:", r.status(), (await r.text()).slice(0,120));
}
await b.close();
