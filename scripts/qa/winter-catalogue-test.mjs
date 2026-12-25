import assert from "node:assert/strict";
import fs from "node:fs";
const items=JSON.parse(fs.readFileSync("data/winter-catalogue-2026-12.json","utf8"));
assert.ok(Array.isArray(items)&&items.length>=50,"expected at least 50 seasonal rows");
const skus=new Set();
for(const p of items){
 assert.ok(p.sku&&!skus.has(p.sku),"SKU must be unique");skus.add(p.sku);
 assert.ok(p.name_ar&&p.name_en&&p.category&&p.form,"bilingual name/category/form required");
 assert.equal(p.active,false,"reference products must remain inactive");
 assert.equal(p.reference_status,"reference_only_unverified");
 assert.ok(p.source_url.startsWith("https://"),"source URL required");
 for(const key of ["price","barcode","qty_on_hand","batch_no","expiry_date"])assert.equal(Object.hasOwn(p,key),false,`must not fabricate ${key}`);
}
console.log(`winter catalogue QA passed: ${items.length} inactive sourced rows`);
