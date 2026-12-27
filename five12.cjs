const { chromium } = require('playwright'); const fs=require('fs');
const tok=fs.readFileSync('/tmp/tok-prod','utf8').trim();
const BASE='https://pharma-phi-three.vercel.app';
(async()=>{
  const b=await chromium.launch();
  const errs=[];
  const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'ar-EG'});
  await c.addCookies([{name:'pharma_session',value:tok,domain:'pharma-phi-three.vercel.app',path:'/'}]);
  const p=await c.newPage(); p.setDefaultTimeout(25000);
  p.on('pageerror',e=>errs.push('page:'+e.message));
  p.on('console',m=>{if(m.type()==='error')errs.push('console:'+m.text().slice(0,140));});
  await p.goto(BASE+'/ar/users',{waitUntil:'networkidle'}); await p.waitForTimeout(2500);
  const counters = await p.evaluate(()=>[...document.querySelectorAll('.perm-count')].map(e=>e.textContent.trim()));
  const names = await p.evaluate(()=>[...document.querySelectorAll('tbody tr')].map(tr=>{const c=tr.querySelectorAll('td'); return {name:c[0]?.innerText.split('\n')[0], role:c[1]?.innerText.trim(), count:tr.querySelector('.perm-count')?.textContent.trim()};}));
  console.log('CHECK1 counters', JSON.stringify(counters));
  console.log('CHECK1 rows', JSON.stringify(names));
  await p.screenshot({path:'/downloads/shots/FIVE-users-1440-ar.png'});
  // open the first permissions matrix in the table
  const opened = await p.evaluate(()=>{
    const btns=[...document.querySelectorAll('tbody tr button')];
    const b=btns.find(x=>/صلاحي|permission/i.test(x.textContent||''))||btns[0];
    if(!b) return false; b.click(); return true;
  });
  await p.waitForTimeout(1500);
  const matrix = await p.evaluate(()=>{
    const counts=[...document.querySelectorAll('[data-testid^="perm-count-"]')].map(e=>e.textContent.replace(/\s+/g,' ').trim());
    const pend=[...document.querySelectorAll('.perm-pending, .perm-count-pending')].map(e=>e.textContent.trim());
    const modal=document.querySelector('.perm-scroll');
    const items=document.querySelectorAll('[data-testid^="perm-work-item-"]').length;
    const disabled=[...document.querySelectorAll('[data-testid^="perm-work-item-"]')].filter(b=>b.disabled).length;
    return {opened:!!modal, counts, pendingBadges:pend.length, pendingSample:pend.slice(0,5), items, disabled};
  });
  console.log('CHECK2', JSON.stringify(matrix));
  await p.screenshot({path:'/downloads/shots/FIVE-permissions-1440-ar.png'});
  console.log('ERRORS', JSON.stringify(errs.slice(0,6)));
  await b.close();
})();
