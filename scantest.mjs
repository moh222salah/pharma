import { chromium } from 'playwright';
import fs from 'fs';
const owner=fs.readFileSync('/tmp/tok-qa-owner','utf8').trim();
const BR3='dd7bab47-779d-4575-9c58-cf0ddd4d1946';
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2, permissions:[],
  storageState:{cookies:[
    {name:'pharma_session',value:owner,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'},
    {name:'pharma_branch',value:BR3,domain:'localhost',path:'/',httpOnly:true,sameSite:'Lax'}],origins:[]}});
// a stubbed camera: a canvas stream with a barcode drawn on it, and a detector that answers once
await c.addInitScript(()=>{
  const cv=document.createElement('canvas'); cv.width=640; cv.height=480;
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#1b2b45'; ctx.fillRect(0,0,640,480);
  ctx.fillStyle='#fff'; let x=120;
  while(x<520){ const w=2+Math.random()*8; ctx.fillRect(x,150,w,180); x+=w+2+Math.random()*6; }
  ctx.fillStyle='#9fc3f5'; ctx.font='20px sans-serif'; ctx.fillText('PH-000431', 250, 380);
  const stream=cv.captureStream(12);
  navigator.mediaDevices.getUserMedia=async()=>stream;
  let n=0;
  window.BarcodeDetector=class { static async getSupportedFormats(){return ['code_128','ean_13'];}
    async detect(){ n++; return n>60 ? [{rawValue:'PH-000431'}] : []; } };
  window.__tracks=()=>stream.getTracks().map(t=>t.readyState);
});
const p=await c.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
await p.goto('http://localhost:3100/ar/pos',{waitUntil:'networkidle',timeout:90000});
await p.waitForTimeout(900);
const glyph=await p.evaluate(()=>{const e=document.querySelector('[data-testid="pos-scan-open"]');const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),aria:e.getAttribute('aria-label')};});
await p.click('[data-testid="pos-scan-open"]');
await p.waitForSelector('[data-testid="scan-sheet"]',{timeout:10000});
await p.waitForTimeout(600);
await p.screenshot({path:'/downloads/shots/SCAN-sheet-390.png'});
const open={sheet:await p.locator('[data-testid="scan-sheet"]').count(), video:await p.evaluate(()=>{const v=document.querySelector('[data-testid="scan-video"]');return v?{w:v.videoWidth,h:v.videoHeight}:null;})};
// let the detector fire
await p.waitForTimeout(2500);
const after={sheet:await p.locator('[data-testid="scan-sheet"]').count(), cart:await p.locator('[data-testid="pos-cart-count"]').innerText().catch(()=>''), tracks:await p.evaluate(()=>window.__tracks?window.__tracks():[])};
await p.screenshot({path:'/downloads/shots/SCAN-after-390.png'});
console.log(JSON.stringify({glyph, open, after, errs:errs.slice(0,3)}));
await c.close(); await b.close();
