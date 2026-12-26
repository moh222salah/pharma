import { chromium } from 'playwright';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1200,height:420},deviceScaleFactor:2});
const p=await c.newPage();
await p.goto('file:///tmp/pharma/docs/assets/hero.svg');
await p.waitForTimeout(1200);
await p.screenshot({path:'/downloads/shots/README-hero.png'});
console.log('ok');
await c.close(); await b.close();
