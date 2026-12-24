import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
await db.query(fs.readFileSync("db/migrations/020_name_fields.sql","utf8"));

const PACK = /(\d+(?:[.,]\d+)?)\s*(?:×\s*\d+\s*)?(أقراص|اقراص|قرص|كبسولات|كبسولة|فيال|فيالة|أمبول|امبول|أكياس|اكياس|كيس|مل|مجم|مج|جم|وحدة|tabs?|caps?|capsules?|vials?|amps?|sachets?|ml|mg|gm|g)\b\.?/gi;
const FORM_AR = [[/tab|tablet|أقراص|اقراص|قرص/i,"أقراص"],[/caps?|capsule|كبسول/i,"كبسولات"],[/susp|syrup|شراب|محلول/i,"شراب"],[/drop|قطرة|نقط/i,"قطرة"],[/cream|كريم/i,"كريم"],[/oint|مرهم/i,"مرهم"],[/suppos|لبوس|تحاميل/i,"لبوس"],[/spray|inhaler|بخاخ/i,"بخاخ"],[/sachet|أكياس|اكياس/i,"أكياس"],[/vial|amp|أمبول|امبول|فيال/i,"أمبول"],[/gel|جل\b/i,"جل"],[/shampoo|lotion|غسول/i,"غسول"]];
const hasAr=(s)=>/[\u0600-\u06FF]/.test(s);

const {rows}=await db.query(`select id,sku,name_ar,name_en,form from products where sku like 'PH-%'`);
const updates=[];
for(const r of rows){
  let ar=(r.name_ar??"").trim(), en=(r.name_en??"").trim();
  // pack size leaves the name and takes its own column
  let pack=null;
  const scan=(txt)=>{ let m,last=null; const re=new RegExp(PACK.source,"gi"); while((m=re.exec(txt))) last=m; return last; };
  const hit = scan(en) ?? scan(ar);
  if (hit) {
    const strength = hit[1], unit = hit[2];
    pack = `${strength} ${unit}`.replace(/\s+/g," ");
    const strip=(txt)=>txt.replace(new RegExp(`\\s*${hit[1].replace(".","\\.")}\\s*${hit[2]}\\b\\.?`,"i")," ").replace(/\s{2,}/g," ").trim();
    en = strip(en); ar = strip(ar);
  }
  let source = "registry";
  if (!hasAr(ar)) {
    // No Arabic name in the registry: derive one from the form and the strength, and say so.
    const form = FORM_AR.find(([re])=>re.test(`${ar} ${en}`))?.[1] ?? (r.form && r.form !== "مستحضر" ? r.form : "مستحضر");
    const strength = pack ? pack.replace(/[^\d.,]/g,"").trim() : "";
    ar = strength ? `${form} ${strength}` : form;
    source = "derived";
  }
  if (ar !== r.name_ar || en !== r.name_en || pack || source !== "registry")
    updates.push({id:r.id, name_ar:ar, name_en:en, pack_size:pack, name_ar_source:source});
}
if (updates.length) {
  await db.query(`update products p set name_ar=x.name_ar, name_en=x.name_en, pack_size=x.pack_size, name_ar_source=x.name_ar_source
    from jsonb_to_recordset($1::jsonb) as x(id uuid, name_ar text, name_en text, pack_size text, name_ar_source text)
    where p.id=x.id`, [JSON.stringify(updates)]);
}
const stats=await db.query(`select name_ar_source, count(*)::int n from products where sku like 'PH-%' group by 1`);
const sample=await db.query(`select sku,name_ar,name_en,pack_size,name_ar_source from products where sku like 'PH-%' order by random() limit 8`);
console.log(JSON.stringify({changed:updates.length, stats:stats.rows, sample:sample.rows},null,1));
await db.end();
