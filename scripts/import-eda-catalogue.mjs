/**
 * Import only explicitly registered rows from an EDA registry export.
 * Usage: DATABASE_URL=... node scripts/import-eda-catalogue.mjs ./eda-approved-drugs.xlsx
 * BRANCH_STOCK_TARGET defaults to 100 and creates planning targets, NOT physical stock.
 */
import pg from "pg";
import * as XLSX from "xlsx";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const file=process.argv[2], url=process.env.DATABASE_URL;
if(!file||!url||!fs.existsSync(file)) throw new Error("Usage: DATABASE_URL=... node scripts/import-eda-catalogue.mjs <EDA-export.xlsx|csv>");
const target=Number(process.env.BRANCH_STOCK_TARGET||100);
if(!Number.isInteger(target)||target<0||target>100000) throw new Error("BRANCH_STOCK_TARGET must be 0..100000");
const source="egyptian-drug-authority-registry";
const sourceUrl=process.env.EDA_SOURCE_URL||"https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx";
const wb=XLSX.readFile(path.resolve(file),{cellDates:true});
const ws=wb.Sheets[wb.SheetNames[0]];
if(!ws) throw new Error("No worksheet in source file");
const rows=XLSX.utils.sheet_to_json(ws,{defval:"",raw:false});
if(!rows.length) throw new Error("Source file is empty");
const norm=s=>String(s??"").trim().toLowerCase().replace(/[\\s_\\-()]+/g,"");
const aliases={
 en:["tradename","commercialnameen","nameen","englishname","الاسمبالانجليزية","الاسمالتجاري"],
 ar:["commercialnamear","namear","arabicname","الاسمالعربي","الاسمبالعربية"],
 reg:["regno","registrationno","drugnumber","registrationnumber","رقمالتسجيل","رقمالدواء"],
 status:["regstatus","registrationstatus","status","حالةالتسجيل","حالةالمستحضر"],
 active:["genericname","scientificname","activeingredient","composition","المادةالفعالة","التركيب"],
 maker:["manufacturer","applicant","company","الشركةالمنتجة","الشركة"],
 strength:["strengthvalue","strength","التركيز","القوة"],
 form:["dosageform","form","الشكلالصيدلي","الشكلالدوائي"],
 route:["route","routeofadministration","طريقالاستعمال","طريقةالاستخدام"],
 gtin:["gtin","barcode","ean","كودالعبوة","الباركود"],
 price:["price","priceegp","retailprice","السعر","سعرالجمهور"]
};
const keys=new Map(Object.keys(rows[0]).map(k=>[norm(k),k]));
const read=(r,f)=>{const k=aliases[f].map(norm).map(x=>keys.get(x)).find(Boolean);return k?String(r[k]??"").trim():"";};
if(!aliases.status.some(a=>keys.has(norm(a)))) throw new Error("Registration-status column is mandatory. Community datasets cannot prove current EDA approval.");
const approved=s=>["valid","registered","approved","active","ساري","ساريالتسجيل","مسجل","مسجلة","معتمد","معتمدة"].includes(norm(s));
function gtin(v){const d=String(v||"").replace(/\\D/g,"");if(![8,12,13,14].includes(d.length))return null;let sum=0,w=3;for(let i=d.length-2;i>=0;i--){sum+=Number(d[i])*w;w=w===3?1:3;}return (10-sum%10)%10===Number(d.at(-1))?d:null;}
const digest=s=>createHash("sha256").update(s).digest("hex");
const items=[], rejected=[];
for(let i=0;i<rows.length;i++){
 const r=rows[i], status=read(r,"status");
 if(!approved(status)){rejected.push({row:i+2,reason:"not_explicitly_registered",status});continue;}
 const en=read(r,"en"),ar=read(r,"ar");
 if(!en&&!ar){rejected.push({row:i+2,reason:"missing_trade_name"});continue;}
 const reg=read(r,"reg"), code=gtin(read(r,"gtin"));
 const identity=[reg,code||read(r,"gtin"),en,ar,read(r,"strength"),read(r,"form")].join("|").toLowerCase();
 const id=digest(identity);
 const price=Number(read(r,"price").replace(/[, ]/g,""));
 items.push({id,sku:"EDA-"+id.slice(0,20).toUpperCase(),reg,en:en||ar,ar:ar||en,active:read(r,"active"),maker:read(r,"maker"),strength:read(r,"strength"),form:read(r,"form"),route:read(r,"route"),status,gtin:code,price:Number.isFinite(price)&&price>0?price:null,raw:r});
}
if(!items.length) throw new Error("No explicitly registered rows. No database changes made.");
const db=new pg.Client({connectionString:url,ssl:/sslmode=require|neon\\.tech/i.test(url)?{rejectUnauthorized:false}:undefined});
await db.connect();let imported=0,targets=0;
try{
 await db.query("begin");
 const branches=(await db.query("select id from branches where active and not is_test")).rows;
 if(!branches.length) throw new Error("No active production branches; refusing import.");
 for(const x of items){
  const p=(await db.query(`insert into products
   (sku,barcode,name_ar,name_en,form,unit,category,tax_rate,min_stock,active,registration_no,active_ingredient,manufacturer,strength,route,dosage_form,regulatory_status,gtin_verified,catalogue_source,catalogue_source_url,catalogue_updated_at,source_url,market_price,market_price_seen_on)
   values($1,$2,$3,$4,$5,$6,'أدوية',0,0,true,$7,$8,$9,$10,$11,$5,'registered',$12,$13,$14,now(),$14,$15,current_date)
   on conflict(sku) do update set barcode=coalesce(excluded.barcode,products.barcode),name_ar=excluded.name_ar,name_en=excluded.name_en,
   registration_no=coalesce(excluded.registration_no,products.registration_no),active_ingredient=coalesce(excluded.active_ingredient,products.active_ingredient),
   manufacturer=coalesce(excluded.manufacturer,products.manufacturer),strength=coalesce(excluded.strength,products.strength),route=coalesce(excluded.route,products.route),
   dosage_form=coalesce(excluded.dosage_form,products.dosage_form),regulatory_status='registered',
   gtin_verified=products.gtin_verified or excluded.gtin_verified,catalogue_source=excluded.catalogue_source,
   catalogue_source_url=excluded.catalogue_source_url,catalogue_updated_at=now(),source_url=excluded.source_url,
   market_price=coalesce(excluded.market_price,products.market_price),
   market_price_seen_on=case when excluded.market_price is not null then current_date else products.market_price_seen_on end returning id`,
   [x.sku,x.gtin,x.ar,x.en,x.form||null,x.form||"عبوة",x.reg||null,x.active||null,x.maker||null,x.strength||null,x.route||null,!!x.gtin,source,sourceUrl,x.price])).rows[0];
  await db.query(`insert into catalogue_import_records(source,external_id,product_id,raw_record) values($1,$2,$3,$4::jsonb)
   on conflict(source,external_id) do update set product_id=excluded.product_id,raw_record=excluded.raw_record,imported_at=now()`,
   [source,x.id,p.id,JSON.stringify(x.raw)]);
  for(const b of branches){await db.query(`insert into branch_product_stock_targets(product_id,branch_id,target_qty,source)
   values($1,$2,$3,'eda-approved-catalogue') on conflict(product_id,branch_id) do nothing`,[p.id,b.id,target]);targets++;}
  imported++;
 }
 await db.query("commit");
}catch(e){await db.query("rollback");throw e;}finally{await db.end();}
console.log(JSON.stringify({source,sourceUrl,file:path.basename(file),rowsRead:rows.length,imported,rejected:rejected.length,rejectedRows:rejected.slice(0,100),branchTargetsCreated:targets,targetQtyPerProductPerBranch:target,physicalStockCreated:0,batchRowsCreated:0,branchSellingPricesCreated:0},null,2));
