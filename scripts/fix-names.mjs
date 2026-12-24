import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const {rows}=await db.query(`select id,sku,name_ar,name_en from products where sku like 'PH-%'`);
const dedupe=(s)=>{const t=s.trim(); const h=Math.floor(t.length/2);
  for (const cut of [h, Math.ceil(t.length/2)]) {
    const a=t.slice(0,cut).trim(), b=t.slice(cut).trim();
    if (a && a.toLowerCase()===b.toLowerCase()) return a;
  }
  return t;};
const hasAr=(s)=>/[\u0600-\u06FF]/.test(s);
const out=[];
for (const r of rows){
  let ar=r.name_ar??"", en=r.name_en??"";
  if(!hasAr(en)||en.length>60){} // keep
  const idx=[...ar].findIndex(ch=>/[A-Za-z]/.test(ch));
  if(idx>0){ en=dedupe(ar.slice(idx)); ar=ar.slice(0,idx).trim(); }
  else if(idx===0){ en=dedupe(ar); ar=""; }
  else { ar=dedupe(ar); }
  en=dedupe(en);
  // name_en currently carries the catalogue group for scraped rows; keep the group in `category`
  const group = r.name_en && r.name_en.length<40 && hasAr(r.name_en) ? r.name_en : null;
  out.push({id:r.id, name_ar: ar || en, name_en: en || ar, category: group});
}
const r1=await db.query(`update products p set name_ar=x.name_ar, name_en=x.name_en,
  category=coalesce(x.category,p.category)
  from jsonb_to_recordset($1::jsonb) as x(id uuid, name_ar text, name_en text, category text)
  where p.id=x.id`, [JSON.stringify(out)]);
const dup=await db.query(`select count(*)::int n from products where sku like 'PH-%' and lower(name_ar)=lower(name_en)`);
const arOnly=await db.query(`select count(*)::int n from products where sku like 'PH-%' and name_ar ~ '[\\u0600-\\u06FF]'`);
const set=await db.query(`update settings set value='صيدلية' where key='pharmacy_name' returning key,value`).catch(e=>({rows:[],err:String(e).slice(0,120)}));
console.log(JSON.stringify({updated:r1.rowCount, identical:dup.rows[0].n, arabicFirst:arOnly.rows[0].n, setting:set.rows}));
await db.end();
