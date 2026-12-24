import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const {rows}=await db.query(`select id,sku,name_ar,name_en,pack_size,name_ar_source from products where sku like 'PH-%'`);
const STOP=/\b(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|susp|syrup|syr|drop|drops|cream|oint|suppos|suppositories|spray|inhaler|sachet|packet|vial|amp|inj|eff|f\.c|e\.c|s\.r|dr|mg|ml|gm|mcg|iu|%|x)\b/i;
const updates=[];
for(const r of rows){
  let ar=(r.name_ar??"").trim();
  let pack=r.pack_size;
  // a pack size that is really a strength is not a pack
  if (pack && /^\d+(?:[.,]\d+)?\s*(mg|mcg|ml|gm|g|iu|%)$/i.test(pack)) pack=null;
  // a repeated trailing word is not a name
  const words=ar.split(/\s+/);
  if (words.length>1 && words[words.length-1]===words[words.length-2]) words.pop();
  ar=words.join(" ");
  // a trailing bare number that duplicates the pack count leaves the name
  const packNum=(pack??"").match(/\d+/)?.[0];
  if (packNum) ar=ar.replace(new RegExp(`\\s+${packNum}\\s*$`),"");
  if (r.name_ar_source==="derived") {
    // the brand stops at the first form, unit or strength word
    const en=(r.name_en??"");
    const cut=en.split(/\s+/).reduce((acc,w)=>{ if(STOP.test(w)) return acc.stop?acc:{stop:true,words:acc.words}; return acc.stop?acc:{stop:false,words:[...acc.words,w]}; },{stop:false,words:[]});
    const brandWords=cut.words.join(" ").trim();
    const brandAr=ar.split(" ").slice(0, brandWords.split(/\s+/).length).join(" ");
    const rest=ar.split(" ").slice(brandWords.split(/\s+/).length);
    // de-duplicate a form word that the brand already carried
    const seen=new Set(); const clean=[];
    for(const w of rest){ if(seen.has(w)) continue; seen.add(w); clean.push(w); }
    ar=[brandAr, ...clean].join(" ").replace(/\s{2,}/g," ").trim();
  }
  if (ar!==r.name_ar || pack!==r.pack_size) updates.push({id:r.id,name_ar:ar,pack_size:pack});
}
if(updates.length) await db.query(`update products p set name_ar=x.name_ar, pack_size=x.pack_size
  from jsonb_to_recordset($1::jsonb) as x(id uuid,name_ar text,pack_size text) where p.id=x.id`,[JSON.stringify(updates)]);
const chk=await db.query(`select
  count(*) filter (where name_ar ~ '\\s\\d+\\s*$') trailing_number,
  count(*) filter (where trim(name_ar) in ('أقراص','كبسولات','شراب','قطرة','كريم','مرهم','لبوس','بخاخ','أكياس','أمبول','مستحضر')) bare_form,
  count(*) filter (where pack_size ~ '^\\d+(\\.\\d+)?\\s*(mg|mcg|ml|gm|g|iu|%)$') pack_is_strength,
  count(*) filter (where name_ar ~ '(\\S+)\\s+\\1$') repeated_word
  from products where sku like 'PH-%'`);
const sample=await db.query(`select name_ar,name_en,pack_size,name_ar_source from products where sku like 'PH-%' and name_ar_source='derived' order by random() limit 8`);
const reg=await db.query(`select name_ar,name_en,pack_size from products where sku like 'PH-%' and name_ar_source='registry' order by random() limit 4`);
console.log(JSON.stringify({updated:updates.length, checks:chk.rows[0], derived:sample.rows, registry:reg.rows},null,1));
await db.end();
