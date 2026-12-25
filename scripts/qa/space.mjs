import { chromium } from "playwright";
import fs from "node:fs";
const token = fs.readFileSync("/tmp/his-token", "utf8").trim();
const br = fs.readFileSync("/tmp/branches.csv", "utf8").trim().split("\n").map((l) => l.split(",")).find((r) => r[0] === "BR1");
const tag = process.argv[2] ?? "before";
const b = await chromium.launch();
const out = {};
for (const [w, h] of [[390, 844], [360, 800]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([
    { name: "pharma_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
    { name: "pharma_branch", value: br[1], domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" },
  ]);
  const p = await ctx.newPage();
  await p.goto("http://localhost:3100/ar/pos", { waitUntil: "networkidle" });
  await p.waitForTimeout(1800);
  out[w] = await p.evaluate(() => {
    const R = (el) => el ? Math.round(el.getBoundingClientRect().height) : null;
    const header = [...document.querySelectorAll("header.app-header")].find((x) => x.getBoundingClientRect().width > 0);
    const lane = document.querySelector(".bottom-lane");
    const dock = document.querySelector(".dock");
    const hero = document.querySelector("[data-pos-hero]");
    const cards = [...document.querySelectorAll('[data-testid^="pos-product-"]')].filter((x) => x.getBoundingClientRect().width > 0);
    const c0 = cards[0];
    const inner = c0 ? [...c0.querySelectorAll("div,span")].map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className.toString().slice(0, 50), h: Math.round(r.height), top: Math.round(r.top), txt: e.children.length === 0 ? e.textContent.slice(0, 18) : "" }; }).filter((x) => x.h > 0) : [];
    const laneCS = lane ? getComputedStyle(lane) : null;
    const dockCS = dock ? getComputedStyle(dock) : null;
    const vh = innerHeight;
    const visible = cards.filter((c) => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= vh - (lane?.getBoundingClientRect().height ?? 0); }).length;
    const heroKids = hero ? [...hero.children].map((e) => ({ cls: e.className.toString().slice(0, 40), h: Math.round(e.getBoundingClientRect().height), pad: getComputedStyle(e).padding })) : [];
    return {
      header: R(header), lane: R(lane), dock: R(dock), hero: R(hero), heroTop: hero ? Math.round(hero.getBoundingClientRect().top) : null,
      card: R(c0), cardW: c0 ? Math.round(c0.getBoundingClientRect().width) : null,
      cardsVisible: visible, cardsOnPage: cards.length,
      laneBg: laneCS && { bg: laneCS.backgroundColor, bt: laneCS.borderTopWidth, sh: laneCS.boxShadow.slice(0, 30), pad: laneCS.padding },
      dockBg: dockCS && { bg: dockCS.backgroundColor, blur: dockCS.backdropFilter, sh: dockCS.boxShadow.slice(0, 30) },
      heroKids, inner,
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
    };
  });
  await p.screenshot({ path: `/downloads/shots/SP-${tag}-${w}.png` });
  await ctx.close();
}
fs.writeFileSync(`/tmp/space-${tag}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 4000));
await b.close();
