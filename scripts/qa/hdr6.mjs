import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const BASE = "http://localhost:3100";
const b = await chromium.launch();
const out = {};
async function ctxFor(w, h, theme) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addInitScript((th) => localStorage.setItem("pharma-theme", th), theme);
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  return ctx;
}
const measure = () => {
  const vis = (el) => el && el.getBoundingClientRect().width > 0;
  const header = [...document.querySelectorAll("header.app-header")].find(vis);
  const R = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x) }; };
  const q = (s) => header?.querySelector(s);
  const brand = q('[data-testid="header-brand"]');
  const menu = q('[data-testid="header-menu"]');
  const field = q('[data-testid="global-search-mobile-input"]');
  const conn = q('[data-testid="connection-control"], [data-testid="conn-dot"]');
  const bell = q('[data-testid="notification-bell"]');
  const so = q('[data-testid="header-signout"]');
  const rows = new Set([...(header?.querySelectorAll("button, input, a, span") ?? [])].filter(vis).map((x) => Math.round(x.getBoundingClientRect().top / 8)));
  const frames = [...(header?.querySelectorAll("button span") ?? [])].filter(vis).map((x) => { const r = x.getBoundingClientRect(); const cs = getComputedStyle(x); return { w: Math.round(r.width), h: Math.round(r.height), r: cs.borderRadius, bg: cs.backgroundColor }; });
  return {
    headerH: header ? Math.round(header.getBoundingClientRect().height) : null,
    brand: brand && { text: brand.textContent.trim(), ...R(brand) },
    menu: menu && R(menu),
    field: field && { ...R(field), radius: getComputedStyle(field).borderRadius, placeholder: field.placeholder },
    conn: conn && R(conn),
    bell: bell && R(bell),
    signout: so && R(so),
    rows: rows.size,
    frames,
    scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
  };
};
for (const [tag, w, h, theme] of [["360-light", 360, 800, "light"], ["390-light", 390, 844, "light"], ["390-dark", 390, 844, "dark"], ["360-dark", 360, 800, "dark"]]) {
  const ctx = await ctxFor(w, h, theme);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(1800);
  out[tag] = await p.evaluate(measure);
  const box = await p.evaluate(() => { const hs = [...document.querySelectorAll("header.app-header")].filter((x) => x.getBoundingClientRect().width > 0); const r = hs[hs.length - 1].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  await p.screenshot({ path: `/downloads/shots/S-${tag}-header.png`, clip: box });
  await p.screenshot({ path: `/downloads/shots/S-${tag}-closed.png` });
  await p.click('[data-testid="header-menu"]');
  await p.waitForTimeout(800);
  await p.screenshot({ path: `/downloads/shots/S-${tag}-open.png` });
  await ctx.close();
}
for (const theme of ["light", "dark"]) {
  const ctx = await ctxFor(1440, 900, theme);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/ar/pos`, { waitUntil: "networkidle" });
  await p.waitForTimeout(2000);
  out[`1440-${theme}`] = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')].filter((x) => x.getBoundingClientRect().width > 0);
    const tops = {};
    cards.forEach((c) => { const t = Math.round(c.getBoundingClientRect().top); tops[t] = (tops[t] || 0) + 1; });
    const firstRow = Object.values(tops)[0] ?? 0;
    const inlineCart = [...document.querySelectorAll("aside, section")].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.width < 500 && r.left > 900 && !x.closest('[role="dialog"]'); }).map((x) => ({ t: x.getAttribute("data-testid"), w: Math.round(x.getBoundingClientRect().width) }));
    return { cardCount: cards.length, cardW: cards[0] ? Math.round(cards[0].getBoundingClientRect().width) : null, perRow: firstRow, inlineCart };
  });
  await p.screenshot({ path: `/downloads/shots/S-1440-${theme}.png` });
  const cartBtn = await p.$('[data-testid="pos-cart-toggle"]');
  if (cartBtn) { await cartBtn.click(); await p.waitForTimeout(900); }
  out[`1440-${theme}`].drawer = await p.evaluate(() => {
    const d = document.querySelector('[role="dialog"], [data-testid="cart-drawer"]');
    if (!d) return null;
    const txt = d.innerText;
    return { w: Math.round(d.getBoundingClientRect().width), h: Math.round(d.getBoundingClientRect().height), titles: (txt.match(/السلة/g) || []).length, hasShiftBanner: /لا توجد وردية مفتوحة|فتح وردية تسجيل بيع/.test(txt), text: txt.slice(0, 300) };
  });
  await p.screenshot({ path: `/downloads/shots/S-1440-${theme}-drawer.png` });
  await ctx.close();
}
fs.writeFileSync("/tmp/hdr6.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
