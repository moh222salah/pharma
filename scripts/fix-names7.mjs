import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const DIG=[[/sch/g,"ش"],[/sh/g,"ش"],[/ch/g,"تش"],[/th/g,"ث"],[/kh/g,"خ"],[/gh/g,"غ"],[/ph/g,"ف"],[/ck/g,"ك"],[/oo/g,"و"],[/ee/g,"ي"],[/ea/g,"ي"],[/ou/g,"و"],[/ai/g,"ي"],[/ay/g,"ي"],[/ey/g,"ي"],[/qu/g,"كو"],[/x/g,"كس"]];
const SINGLE={a:"ا",b:"ب",d:"د",e:"ي",f:"ف",g:"ج",h:"ه",i:"ي",j:"ج",k:"ك",l:"ل",m:"م",n:"ن",o:"و",p:"ب",q:"ق",r:"ر",s:"س",t:"ت",u:"و",v:"ف",w:"و",y:"ي",z:"ز"};
const LETTERS={c:"سي",b:"بي",d:"دي",g:"جي",p:"بي",t:"تي",v:"في"};
const tw=(w)=>{const s0=w.toLowerCase().trim(); if(!s0) return ""; if(s0.length===1) return LETTERS[s0]??SINGLE[s0]??s0;
  let s=s0; for(const [re,ar] of DIG) s=s.replace(re,ar); let out="";
  for(let i=0;i<s.length;i++){const ch=s[i]; if(ch==="c"){const nx=s[i+1]??""; out+="iey".includes(nx)?"س":"ك"; continue;} out+=SINGLE[ch]??(/[\u0600-\u06FF]/.test(ch)?ch:"");}
  return out.replace(/(.)\1+/g,"");};
const tb=(t)=>t.split(/\s+/).map(tw).filter(Boolean).join(" ").trim();
const STOP=/\b(tab|tabs|tablet|cap|caps|capsule|susp|syrup|syr|drop|drops|cream|oint|suppos|spray|inhaler|sachet|vial|amp|inj|eff|f\.c|e\.c|s\.r|dr|mg|ml|gm|mcg|iu|x)\b/i;
const FORM=[[/\beff\b/i,"أقراص فوارة"],[/\btabs?\b|tablet/i,"أقراص"],[/\bcaps?\b|capsule/i,"كبسولات"],[/\bsusp\b|syrup|syp/i,"شراب"],[/\bdrops?\b/i,"قطرة"],[/\bcream\b/i,"كريم"],[/\boint\b/i,"مرهم"],[/\bsuppos\b/i,"لبوس"],[/\bspray\b|inhaler/i,"بخاخ"],[/\bsachet\b/i,"أكياس"],[/\bvial\b|\bamp\b|i\.v|i\.m/i,"أمبول"]];
const {rows}=await db.query(`select id,sku,name_ar,name_en from products where sku like 'PH-%' and name_ar_source in ('needs_ar_name','derived')`);
const updates=[];
for(const r of rows){
  const en=r.name_en??"";
  const words=en.split(/\s+/);
  const brandWords=[]; for(const w of words){ if(STOP.test(w)) break; brandWords.push(w); }
  const brandAr=tb(brandWords.join(" "));
  if(brandAr.length<3) continue;
  const strength=(en.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|ml|gm|g|iu|%)/i)??[]);
  const UNIT={mg:"مجم",mcg:"مكجم",ml:"مل",gm:"جم",g:"جم",iu:"وحدة","%":"%"};
  const strengthAr=strength.length?`${strength[1].replace(",",".")} ${UNIT[strength[2].toLowerCase()]??""}`.trim():"";
  const formAr=FORM.find(([rx])=>rx.test(en))?.[1]??"";
  const next=[brandAr,strengthAr,formAr].filter(Boolean).join(" ").trim();
  if(next!==r.name_ar) updates.push({id:r.id,name_ar:next,name_ar_source:"derived"});
}
if(updates.length) await db.query(`update products p set name_ar=x.name_ar, name_ar_source=x.name_ar_source
  from jsonb_to_recordset($1::jsonb) as x(id uuid,name_ar text,name_ar_source text) where p.id=x.id`,[JSON.stringify(updates)]);
const stats=await db.query(`select name_ar_source,count(*)::int n from products where sku like 'PH-%' group by 1`);
const latin=await db.query(`select count(*)::int n from products where sku like 'PH-%' and name_ar !~ '[\\u0600-\\u06FF]'`);
const s=await db.query(`select name_ar,name_en from products where sku in ('PH-000369','PH-000358','PH-000374','PH-000284','PH-000008','PH-000208')`);
console.log(JSON.stringify({updated:updates.length,stats:stats.rows,latinOnly:latin.rows[0].n,was: s.rows},null,1));
await db.end();
