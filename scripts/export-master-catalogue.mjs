/* Export the master Egypt catalogue as inactive reference products only.
   This creates a local XLSX file; it never connects to the database or creates stock/prices. */
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
const input="data/master-catalogue-2026-12.json";
const output="data/exports/pharma-master-catalogue-2026-12.xlsx";
const items=JSON.parse(fs.readFileSync(input,"utf8"));
if(!Array.isArray(items)||items.length<500)throw new Error("master_catalogue_below_500");
const products=items.map(p=>({sku:p.sku,barcode:"",name_ar:p.name_ar,name_en:p.name_en,form:p.form,unit:p.unit,category:p.category,tax_rate:p.tax_rate,min_stock:p.min_stock,active:false}));
const wb=XLSX.utils.book_new();
const add=(name,rows,headers)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows,{header:headers}),name);
add("الأصناف",products,["sku","barcode","name_ar","name_en","form","unit","category","tax_rate","min_stock","active"]);
add("الأسعار لكل فرع",[],["sku","branch_code","price"]);
add("المخزون الافتتاحي",[],["sku","branch_code","batch_no","expiry_date","qty_on_hand","cost","supplier"]);
add("الفروع",[],["code","name_ar","name_en","address","phone"]);
fs.mkdirSync(path.dirname(output),{recursive:true});XLSX.writeFile(wb,output);
console.log(JSON.stringify({output,products:products.length,active:0,prices:0,batches:0,branches:0},null,2));
