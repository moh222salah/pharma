import { chromium } from "@playwright/test";
const b = await chromium.launch();
for (const [name, width, scheme] of [["readme-1440", 1440, "light"], ["readme-390", 390, "light"], ["readme-1440-dark", 1440, "dark"]]) {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme });
  const page = await ctx.newPage();
  await page.goto("file:///tmp/pharma/readme-preview.html", { waitUntil: "load" });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `/tmp/${name}.png`, fullPage: true });
  const overflow = await page.evaluate(() => {
    const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().width > window.innerWidth + 1)
      .map((el) => el.tagName + "." + (el.className || "") + " " + Math.round(el.getBoundingClientRect().width));
    return { over: document.documentElement.scrollWidth > window.innerWidth + 1, wide: wide.slice(0, 6) };
  });
  const broken = await page.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
  console.log(name, "hscroll:", overflow, "broken images:", broken.length);
  await ctx.close();
}
await b.close();
