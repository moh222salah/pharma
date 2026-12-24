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
const FORMS=[[/\beff\b|efferv/i,"أقراص فوارة"],[/\btabs?\b|tablet/i,"أقراص"],[/\bcaps?\b|capsule/i,"كبسولات"],
  [/\bsusp\b|\bsyrup\b/i,"شراب"],[/\bdrops?\b/i,"قطرة"],[/\bcream\b/i,"كريم"],[/\boint\b/i,"مرهم"],
  [/\bsuppos\b/i,"لبوس"],[/\bspray\b|inhaler/i,"بخاخ"],[/\bsachet\b|packet/i,"أكياس"],[/\bvial\b|\bamp\b|\binj\b/i,"أمبول"],[/\bpens?\b/i,"أقلام"]];
const UNIT={mg:"مجم",mcg:"مكجم",ml:"مل",gm:"جم",g:"جم",iu:"وحدة","%":"%"};

const {rows}=await db.query(`select id,sku,name_ar,name_en,name_raw,pack_size,name_ar_source from products where sku like 'PH-%'`);
const updates=[];
for(const r of rows){
  const source = `${r.name_raw ?? ""} ${r.name_en ?? ""}`.toLowerCase();
  const strength = source.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|ml|gm|g|iu|%)\b/i);
  const strengthKey = strength ? `${strength[1]}${strength[2]}` : null;
  // the pack is the count plus the thing counted, and it is never the strength itself
  let pack = null;
  const re=/(\d+)\s*(?:[x×]\s*\d+\s*)?(f\.c\.\s*)?(tabs?|tablets?|caps?|capsules?|pens?|sachets?|vials?|amps?|suppos|suppositories)\b/gi;
  let m;
  while((m=re.exec(source))) pack = `${m[1]} ${m[3].replace(/\.$/,"")}`;
  if (!pack && /(\d+)\s*ml\b/i.test(source) && !/mg\/ml/i.test(source)) {
    const ml = source.match(/(\d+)\s*ml\b/i); pack = `${ml[1]} ml`;
  }
  if (pack && strengthKey && pack.replace(/\s/g,"") === strengthKey) pack = null;

  let ar = (r.name_ar ?? "").trim();
  if (r.name_ar_source === "derived") {
    const brandText = ((r.name_en ?? "").match(/^[A-Za-z][A-Za-z .&-]*?(?=\s*\d|\s*$)/) ?? [""])[0].trim();
    const strengthAr = strength ? `${strength[1].replace(",", ".")} ${UNIT[strength[2].toLowerCase()] ?? ""}`.trim() : "";
    const formAr = FORMS.find(([rx])=>rx.test(r.name_en ?? ""))?.[1] ?? "";
    const brandAr = brandText ? tb(brandText) : "";
    if (brandAr.length >= 3) ar = [brandAr, strengthAr, formAr].filter(Boolean).join(" ").replace(/\s{2,}/g," ").trim();
  }
  if (pack !== r.pack_size || ar !== r.name_ar) updates.push({ id:r.id, name_ar:ar, pack_size:pack });
}
if (updates.length) await db.query(`update products p set name_ar=x.name_ar, pack_size=x.pack_size
  from jsonb_to_recordset($1::jsonb) as x(id uuid,name_ar text,pack_size text) where p.id=x.id`,[JSON.stringify(updates)]);

const chk=await db.query(`select
  count(*) filter (where name_ar ~ '\\s\\d+\\s*$') trailing_number,
  count(*) filter (where trim(name_ar) in ('أقراص','كبسولات','شراب','قطرة','كريم','مرهم','لبوس','بخاخ','أكياس','أمبول','مستحضر')) bare_form,
  count(*) filter (where name_ar !~ '[\\u0600-\\u06FF]') no_arabic,
  count(*) filter (where pack_size ~ '(mg|ml|mcg|gm|iu|%)') pack_is_strength
  from products where sku like 'PH-%'`);
const sample=await db.query(`select sku,name_ar,name_en,pack_size,name_ar_source from products where sku like 'PH-%' and name_ar_source='derived' order by random() limit 6`);
console.log(JSON.stringify({updated:updates.length, checks:chk.rows[0], sample:sample.rows},null,1));
await db.end();
