import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const {rows}=await db.query(`select id,sku,name_ar,name_en,pack_size,form,name_ar_source from products where sku like 'PH-%'`);
const FORM_AR=[[/tab|tablet|أقراص|اقراص|قرص/i,"أقراص"],[/caps?|capsule|كبسول/i,"كبسولات"],[/susp|syrup|شراب|محلول/i,"شراب"],[/drop|قطرة|نقط/i,"قطرة"],[/cream|كريم/i,"كريم"],[/oint|مرهم/i,"مرهم"],[/suppos|لبوس|تحاميل/i,"لبوس"],[/spray|inhaler|بخاخ/i,"بخاخ"],[/sachet|أكياس|اكياس/i,"أكياس"],[/vial|amp|أمبول|امبول|فيال/i,"أمبول"],[/gel|جل\b/i,"جل"],[/shampoo|lotion|غسول/i,"غسول"]];
const UNIT={mg:"مجم",mcg:"مكجم",ml:"مل",gm:"جم",g:"جم",iu:"وحدة","%":"%"};
const updates=[];
for(const r of rows){
  let ar=(r.name_ar??"").trim(), en=(r.name_en??"").trim();
  if (r.name_ar_source==="derived"){
    const s = en.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|ml|gm|g|iu|%)\b/i) || ar.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|ml|gm|g|iu|%)\b/i);
    const form = FORM_AR.find(([re])=>re.test(`${en} ${ar}`))?.[1] ?? (r.form && r.form!=="مستحضر" ? r.form : "مستحضر");
    const strength = s ? `${s[1].replace(",", ".")} ${UNIT[s[2].toLowerCase()] ?? ""}`.trim() : "";
    const next = strength ? `${form} ${strength}` : form;
    if (next !== ar) updates.push({id:r.id, name_ar:next});
  }
  // a stray bracket or trailing dash is not part of a name
  const cleaned = ar.replace(/\s*[()]\s*$/,"").replace(/\s*-\s*$/,"").replace(/\s{2,}/g," ").trim();
  if (cleaned !== ar && !updates.some(u=>u.id===r.id)) updates.push({id:r.id, name_ar:cleaned});
}
if (updates.length) await db.query(`update products p set name_ar=x.name_ar from jsonb_to_recordset($1::jsonb) as x(id uuid,name_ar text) where p.id=x.id`,[JSON.stringify(updates)]);
const sample=await db.query(`select sku,name_ar,name_en,pack_size,name_ar_source from products where sku like 'PH-%' and name_ar_source='derived' order by random() limit 6`);
const bad=await db.query(`select count(*)::int n from products where sku like 'PH-%' and (name_ar ~ '^[^\\u0600-\\u06FF]*$' or length(trim(name_ar))<3)`);
console.log(JSON.stringify({updated:updates.length, derivedSample:sample.rows, noArabic:bad.rows[0].n},null,1));
await db.end();
