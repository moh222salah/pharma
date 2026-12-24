import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();

const DIG=[[/sch/g,"ش"],[/sh/g,"ش"],[/ch/g,"تش"],[/th/g,"ث"],[/kh/g,"خ"],[/gh/g,"غ"],[/ph/g,"ف"],[/ck/g,"ك"],[/oo/g,"و"],[/ee/g,"ي"],[/ea/g,"ي"],[/ou/g,"و"],[/ai/g,"ي"],[/ay/g,"ي"],[/ey/g,"ي"],[/qu/g,"كو"],[/x/g,"كس"]];
const SINGLE={a:"ا",b:"ب",d:"د",e:"ي",f:"ف",g:"ج",h:"ه",i:"ي",j:"ج",k:"ك",l:"ل",m:"م",n:"ن",o:"و",p:"ب",q:"ق",r:"ر",s:"س",t:"ت",u:"و",v:"ف",w:"و",y:"ي",z:"ز"};
const LETTERS={c:"سي",b:"بي",d:"دي",g:"جي",p:"بي",t:"تي",v:"في"};
const translitWord=(word)=>{const w=word.toLowerCase().trim(); if(!w) return ""; if(w.length===1) return LETTERS[w]??SINGLE[w]??w;
  let s=w; for(const [re,ar] of DIG) s=s.replace(re,ar);
  let out=""; for(let i=0;i<s.length;i++){const ch=s[i];
    if(ch==="c"){const nx=s[i+1]??""; out+="iey".includes(nx)?"س":"ك"; continue;}
    out+=SINGLE[ch]??(/[\u0600-\u06FF]/.test(ch)?ch:"");}
  return out.replace(/(.)\1+/g,"");};
const translitBrand=(t)=>t.split(/\s+/).map(translitWord).filter(Boolean).join(" ").trim();

const FORMS=[[/\beff\b|efferv|فوار/i,"أقراص فوارة"],[/\btabs?\b|tablet/i,"أقراص"],[/\bcaps?\b|capsule/i,"كبسولات"],
  [/\bsusp\b|\bsyrup\b/i,"شراب"],[/\bdrops?\b/i,"قطرة"],[/\bcream\b/i,"كريم"],[/\boint\b/i,"مرهم"],
  [/\bsuppos\b/i,"لبوس"],[/\bspray\b|inhaler/i,"بخاخ"],[/\bsachet\b|\bpacket\b/i,"أكياس"],[/\bvial\b|\bamp\b|\binj\b/i,"أمبول"]];
const UNIT={mg:"مجم",mcg:"مكجم",ml:"مل",gm:"جم",g:"جم",iu:"وحدة","%":"%"};

const {rows}=await db.query(`select id,sku,name_ar,name_en,pack_size,form,name_ar_source from products where sku like 'PH-%'`);
const updates=[];
for(const r of rows){
  let ar=(r.name_ar??"").trim(), en=(r.name_en??"").trim();
  const packNum=(r.pack_size??"").match(/\d+/)?.[0] ?? null;

  // 1. a trailing bare pack quantity that already sits in pack_size leaves the name
  if (packNum) {
    const m = ar.match(new RegExp(`\\s+${packNum}\\s*$`));
    if (m) ar = ar.slice(0, m.index).trim();
  }

  // 2. a derived name is a transliterated brand plus form and strength, never a bare form word
  if (r.name_ar_source === "derived") {
    const brand = en.split(/\s+/).takeWhile ? en : en;
    const brandText = (en.match(/^[A-Za-z][A-Za-z .&-]*?(?=\s*\d|\s*$)/) ?? [""])[0].trim();
    const strength = (en.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|ml|gm|g|iu|%)/i) ?? []);
    const strengthAr = strength.length ? `${strength[1].replace(",", ".")} ${UNIT[strength[2].toLowerCase()] ?? ""}`.trim() : "";
    const formAr = FORMS.find(([re])=>re.test(en)||re.test(ar))?.[1] ?? (r.form && r.form!=="مستحضر" ? r.form : "");
    const brandAr = brandText ? translitBrand(brandText) : "";
    if (brandAr && brandAr.length >= 3) {
      ar = [brandAr, strengthAr, formAr].filter(Boolean).join(" ").replace(/\s{2,}/g," ").trim();
    } else {
      // An unreadable brand token is not worth a guess: keep the Latin name and say it needs one.
      ar = en || ar;
      updates.push({ id:r.id, name_ar:ar, name_ar_source:"needs_ar_name" });
      continue;
    }
  }
  if (ar !== r.name_ar) updates.push({ id:r.id, name_ar:ar, name_ar_source:r.name_ar_source });
}
// dedupe by id, last write wins
const byId = new Map(updates.map(u=>[u.id,u]));
if (byId.size) {
  await db.query(`update products p set name_ar=x.name_ar, name_ar_source=coalesce(x.name_ar_source,p.name_ar_source)
    from jsonb_to_recordset($1::jsonb) as x(id uuid,name_ar text,name_ar_source text) where p.id=x.id`,
    [JSON.stringify([...byId.values()])]);
}
const stats = await db.query(`select name_ar_source, count(*)::int n from products where sku like 'PH-%' group by 1`);
const bare = await db.query(`select count(*)::int n from products where sku like 'PH-%' and trim(name_ar) in ('أقراص','كبسولات','شراب','قطرة','كريم','مرهم','لبوس','بخاخ','أكياس','أمبول','مستحضر','جل','غسول')`);
const trailing = await db.query(`select count(*)::int n from products where sku like 'PH-%' and pack_size is not null and name_ar ~ ('\\s' || (regexp_match(pack_size,'\\d+'))[1] || '\\s*$')`);
const sample = await db.query(`select sku,name_ar,name_en,pack_size,name_ar_source from products where sku like 'PH-%' and name_ar_source in ('derived','needs_ar_name') order by random() limit 10`);
console.log(JSON.stringify({changed:byId.size, stats:stats.rows, bareFormOnly:bare.rows[0].n, trailingPack:trailing.rows[0].n, sample:sample.rows},null,1));
await db.end();
