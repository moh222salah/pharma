import { chromium } from 'playwright';
import fs from 'fs';
const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch(); const r={};
for (const [w,h] of [[390,844],[717,900],[1440,900]]) {
  const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
  const p=await c.newPage(); await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  r[w]=await p.evaluate(()=>{
    const f=document.querySelector('.phx-search'), tile=document.querySelector('[data-testid="pos-scan-open"]');
    const inp=document.querySelector('[data-testid="pos-search"]');
    const fb=f.getBoundingClientRect(), tb=tile.getBoundingClientRect();
    const cs=getComputedStyle(inp);
    const ctx=document.createElement('canvas').getContext('2d'); ctx.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const ph=inp.getAttribute('placeholder');
    return {field:{x:Math.round(fb.x),y:Math.round(fb.y),w:Math.round(fb.width),h:Math.round(fb.height)},
      tile:{w:Math.round(tb.width),h:Math.round(tb.height)}, inside: tb.left>=fb.left-1&&tb.right<=fb.right+1,
      placeholder:ph, textW:Math.ceil(ctx.measureText(ph||'').width), inputW:inp.clientWidth,
      fits: Math.ceil(ctx.measureText(ph||'').width)<=inp.clientWidth-2,
      line: !!document.querySelector('.phx-scan-line'), overflow:document.documentElement.scrollWidth-innerWidth};
  });
  await p.screenshot({path:`/downloads/shots/HERO6-${w}.png`,clip:{x:0,y:0,width:w,height:Math.min(h,480)}});
  await c.close();
}
console.log(JSON.stringify(r,null,1)); await b.close();
