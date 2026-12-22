import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:3100";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + "/ar/login");
await page.getByLabel("البريد الإلكتروني").fill("p0.owner@pharma.local");
await page.getByLabel("كلمة المرور").fill(process.env.P0_OWNER_PASS);
await page.getByRole("button", { name: "تسجيل الدخول" }).click();
await page.waitForURL(/\/ar\/today/);
for (const name of ["أ. محمود عبد الرحمن", "أ. هدى السيد", "أ. كريم فؤاد"]) {
  const res = await ctx.request.post(`${BASE}/api/customers`, { data: { action: "create", name } });
  const body = await res.json().catch(() => ({}));
  console.log(name, res.status(), body.customer_id ?? body.error ?? "");
}
await b.close();
