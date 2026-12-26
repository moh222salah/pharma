const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
  const b64=fs.readFileSync('/tmp/barcode.b64','utf8');
  const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/feed-off.y4m']});
  const c=await b.newContext({viewport:{width:390,height:844},permissions:['camera']});
  const p=await c.newPage(); p.setDefaultTimeout(8000);
  await p.goto('http://localhost:3100/ar/login');
  const out=await p.evaluate(async (b64)=>{
    const zxlib=await import('/_next/static/chunks/'+'').catch(()=>null);
    return 'skip';
  }, b64).catch(e=>'err '+e.message);
  // use the app bundle indirectly: load zxing from node_modules path is not available in page; instead decode via a fresh module import of the app chunk is unreliable
  const r=await p.evaluate(async (b64)=>{
    const img=new Image(); img.src='data:image/png;base64,'+b64;
    await new Promise(res=>{img.onload=res;});
    const cv=document.createElement('canvas'); cv.width=img.width; cv.height=img.height;
    cv.getContext('2d').drawImage(img,0,0);
    return {w:img.width,h:img.height};
  }, b64);
  console.log(JSON.stringify(r));
  // capture the fake video frame for a visual check
  await p.evaluate(()=>{const v=document.createElement('video');v.id='probe';v.muted=true;document.body.appendChild(v);return navigator.mediaDevices.getUserMedia({video:true}).then(s=>{v.srcObject=s;return v.play();});});
  await p.waitForTimeout(1500);
  const shot=await p.evaluate(()=>{const v=document.getElementById('probe');const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d').drawImage(v,0,0);return c.toDataURL('image/png');});
  fs.writeFileSync('/downloads/shots/FEED-frame.png', Buffer.from(shot.split(',')[1],'base64'));
  console.log('frame saved');
  await b.close();
})();
