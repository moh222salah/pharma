const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync(process.env.TOK||'/tmp/tok-qa-owner','utf8').trim();
const BASE=process.env.BASE||'http://localhost:3100';
const HOST=process.env.HOST||'localhost';
const TAG=process.env.TAG||'DK';
const rgb=s=>{const m=(s||'').match(/\d+(\.\d+)?/g); if(!m) return null; return m.slice(0,3).map(Number);};
const L=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]);};
const ratio=(a,b)=>{if(!a||!b)return null;const l1=L(a),l2=L(b);return Math.round(((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05))*100)/100;};
(async()=>{
  const b=await chromium.launch();
  const shots=[[390,844,'ar','light'],[768,1024,'ar','light'],[1440,900,'ar','light'],[390,844,'en','light'],[390,844,'ar','dark']];
  for(const [w,h,loc,theme] of shots){
    const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:loc==='ar'?'ar-EG':'en-US'});
    await c.addCookies([{name:'pharma_session',value:tok,domain:HOST,path:'/'}]);
    await c.addInitScript((t)=>{try{localStorage.setItem('pharma-theme',t)}catch(e){}},theme);
    const p=await c.newPage(); p.setDefaultTimeout(20000);
    const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120));});
    await p.goto(BASE+'/'+loc+'/pos',{waitUntil:'domcontentloaded'}); await p.waitForTimeout(2600);
    await p.evaluate((t)=>{document.documentElement.dataset.theme=t;},theme);
    await p.waitForTimeout(500);
    await p.locator('.phx').first().screenshot({path:`/downloads/shots/${TAG}-${w}-${loc}-${theme}.png`});
    const m=await p.evaluate(()=>{
      const g=(sel,prop)=>{const e=document.querySelector(sel); return e?getComputedStyle(e)[prop]:null;};
      const chip=document.querySelector('.phx-statuschip'), search=document.querySelector('.phx-search'), rail=document.querySelector('.phx-row .pos-rail-btn'), title=document.querySelector('.phx-title'), scan=document.querySelector('.phx-scan'), band=document.querySelector('.phx-field');
      const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)};};
      return {
        chipBg:g('.phx-statuschip','backgroundColor'), chipColor:g('.phx-statuschip','color'),
        chipB: chip?getComputedStyle(chip).backgroundImage.slice(0,40):null,
        searchBg:g('.phx-search','backgroundColor'), searchColor:g('.phx-search input','color'),
        placeholder:g('.phx-search input','color'),
        railBg:g('.phx-row .pos-rail-btn','backgroundColor'), railColor:g('.phx-row .pos-rail-btn','color'),
        titleColor:g('.phx-title','color'), bandBg:getComputedStyle(band).backgroundColor,
        scanBg:g('.phx-scan','backgroundColor'), scanColor:g('.phx-scan','color'),
        magnifier:g('.phx-search-ico','color'),
        sizes:{chip:R(chip), search:R(search), rail:R(rail), title:R(title), scan:R(scan)},
        rowKids:[...document.querySelectorAll('.phx-row > *')].map(k=>({w:Math.round(k.getBoundingClientRect().width),h:Math.round(k.getBoundingClientRect().height)})),
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        hintColor: (()=>{const e=document.querySelector('.phx-hint-base'); return e?getComputedStyle(e).color:null;})()
      };
    });
    if(theme==='light'){
      const chipBg=rgb(m.chipB?null:m.chipBg)||rgb('rgb(12,35,78)');
      const dark=rgb('rgb(12,35,78)');
      m.ratios={
        chipText: ratio(rgb('rgb(255,255,255)'), dark),
        chipSecondary: ratio(rgb('rgb(215,227,246)'), dark),
        railText: ratio(rgb('rgb(255,255,255)'), dark),
        inputText: ratio(rgb('rgb(255,255,255)'), dark),
        placeholder: ratio(rgb('rgb(201,216,242)'), dark),
        magnifier: ratio(rgb('rgb(185,205,234)'), dark),
        titleOnBand: ratio(dark, rgb('rgb(246,249,255)')),
        scanBarsOnPane: ratio(dark, rgb('rgb(255,255,255)')),
        chipBgRaw: m.chipBg, railBgRaw: m.railBg, searchBgRaw: m.searchBg
      };
    }
    console.log(w,loc,theme,JSON.stringify(m),'ERR',errs.length);
    await c.close();
  }
  await b.close();
})();
