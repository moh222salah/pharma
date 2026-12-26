const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{const tok=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},locale:'ar-EG'});
await c.addCookies([{name:'pharma_session',value:tok,domain:'localhost',path:'/'}]);
const p=await c.newPage();await p.goto('http://localhost:3100/ar/products',{waitUntil:'networkidle'});await p.waitForTimeout(1200);
const r=await p.evaluate(()=>{
 const g=(s)=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();const st=getComputedStyle(e);return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),disp:st.display,vis:st.visibility,op:st.opacity};};
 const all=[...document.querySelectorAll('[data-testid="header-shop-name"]')].map(e=>{const b=e.getBoundingClientRect();const h=e.closest('header');const hb=h?h.getBoundingClientRect():null;return {txt:e.textContent,w:Math.round(b.width),x:Math.round(b.x),y:Math.round(b.y),headerW:hb?Math.round(hb.width):null,headerH:hb?Math.round(hb.height):null};});
 return {all};
});
console.log(JSON.stringify(r,null,1));await b.close();})();
