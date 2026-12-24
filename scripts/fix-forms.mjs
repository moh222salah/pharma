import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const {rows}=await db.query(`select id,sku,name_ar,name_en,form,category from products where sku like 'PH-%'`);
const F=[[/بخاخ|inhaler|spray/i,"بخاخ"],[/لبوس|تحاميل|suppos/i,"لبوس"],[/فيال|vial/i,"فيال"],
 [/أكياس|اكياس|sachet|packet/i,"أكياس"],[/حقن|امبول|أمبول|ampoule|injection|i\.v|i\.m/i,"أمبول"],
 [/قطرة|قطره|نقط|drop/i,"قطرة"],[/كريم|مرهم|جل|cream|ointment|gel/i,"كريم"],
 [/غسول|lotion|shampoo|غسول/i,"غسول"],[/شراب|محلول|susp|syrup|solution/i,"شراب"],
 [/كبسول|capsule|caps/i,"كبسولات"],[/اقراص|أقراص|قرص|tab|tablet/i,"أقراص"]];
const letters=(s)=>(s.match(/[A-Za-z\u0600-\u06FF]/g)||[]).length;
const dedupe=(t)=>{t=t.trim();const h=Math.floor(t.length/2);
  for(const c of [h,Math.ceil(t.length/2)]){const a=t.slice(0,c).trim(),b=t.slice(c).trim();if(a&&a.toLowerCase()===b.toLowerCase())return a;}return t;};
const out=[];
for(const r of rows){
  const ar=(r.name_ar??"").trim(), en=(r.name_en??"").trim();
  const fixedAr = letters(ar) < 3 ? (en || ar) : ar;      // "1 2 3" is not a name
  const text=`${fixedAr} ${en}`;
  const form=F.find(([re])=>re.test(text))?.[1] ?? (r.form || "مستحضر");
  if (fixedAr!==ar || form!==r.form) out.push({id:r.id,name_ar:fixedAr,form});
}
if(out.length){
  await db.query(`update products p set name_ar=x.name_ar, form=x.form
    from jsonb_to_recordset($1::jsonb) as x(id uuid,name_ar text,form text) where p.id=x.id`,[JSON.stringify(out)]);
}
const forms=await db.query(`select form,count(*)::int n from products where sku like 'PH-%' group by 1 order by n desc`);
const bad=await db.query(`select count(*)::int n from products where sku like 'PH-%' and (name_ar !~ '[A-Za-z\\u0600-\\u06FF]' or length(trim(name_ar))<6)`);
console.log(JSON.stringify({fixed:out.length, forms:forms.rows, stillBad:bad.rows[0].n}));
await db.end();
