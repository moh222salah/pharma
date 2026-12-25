import assert from "node:assert/strict";
import fs from "node:fs";
const rows=JSON.parse(fs.readFileSync("data/master-catalogue-2026-12.json","utf8"));
assert.ok(Array.isArray(rows)&&rows.length>=500,"master catalogue must contain at least 500 rows");
const skus=new Set(), names=new Set();
const norm=s=>String(s||"").toLowerCase().normalize("NFKD").replace(/[\u064B-\u065F\u0670]/g,"").replace(/[^\p{L}\p{N}]+/gu,"");
for(const p of rows){
 assert.ok(p.sku&&!skus.has(p.sku),"unique SKU required");skus.add(p.sku);
 assert.ok(p.name_ar&&p.name_en&&p.category&&p.form,"bilingual source names/category/form required");
 assert.equal(p.active,false,"master references must stay inactive");
 assert.equal(p.reference_status,"reference_only_unverified");
 assert.equal(p.tax_review_required,true);
 assert.ok(p.source_url?.startsWith("https://"),"source URL required");
 if(p.source_type==="eda_otc")assert.ok(p.source_url.includes("edaegypt.gov.eg")&&p.regulatory_reference,"EDA OTC tag must be backed by the EDA source");
 for(const key of ["price","barcode","qty_on_hand","batch_no","expiry_date","cost","supplier"])assert.equal(Object.hasOwn(p,key),false,`must not fabricate ${key}`);
 for(const name of [norm(p.name_ar),norm(p.name_en)].filter(x=>x.length>5)){
  assert.equal(names.has(name),false,"normalized product name duplicate");
  names.add(name);
 }
}
console.log(`master catalogue QA passed: ${rows.length} inactive sourced references`);
