/**
 * Import existing public Egyptian pharmacy catalogue snapshots as inactive candidates.
 * Usage: DATABASE_URL=... node scripts/import-public-catalogue.mjs
 * This is not an EDA registry import and does not certify product registration.
 */
import pg from "pg";
import fs from "node:fs";
import { createHash } from "node:crypto";
const url=process.env.DATABASE_URL;
if(!url) throw new Error("DATABASE_URL is required");
const readJson=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),"utf8"));
const additions=readJson("../data/catalogue-additions-2026-12-25.json");
const snapshots=readJson("../data/catalogue-prices-2026-12-24.json");
const sourceAdd="adwya-medicines-directory",sourceLog="adwya-price-log";
const normalize=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[ً-ْـ]/g,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/[^a-z0-9\u0600-\u06ff]+/g," ").trim().replace(/\s+/g," ");
const hash=s=>createHash("sha256").update(s).digest("hex");
const cancelled=x=>/cancelled|withdrawn|ملغي|ملغى|مسحوب/i.test([x.name_ar,x.name_en].join(" "));
const forms=[[/اقراص|قرص|tab|tablet/i,"أقراص"],[/كبسول|caps/i,"كبسولات"],[/شراب|susp|syrup/i,"شراب"],[/امبول|ampoule|vial|infusion/i,"أمبول/محلول"],[/كريم|cream/i,"كريم"],[/مرهم|oint/i,"مرهم"],[/قطرة|قطره|drop/i,"قطرة"],[/لبوس|suppos/i,"لبوس"],[/بخاخ|spray|inhaler/i,"بخاخ"],[/اكياس|أكياس|sachet|packet/i,"أكياس"],[/جل|gel/i,"جل"],[/غسول|lotion|shampoo/i,"غسول"]];
const inferForm=(...v)=>forms.find(([re])=>re.test(v.join(" ")))?.[1]||"مستحضر";
const inferPack=(...v)=>{const m=v.join(" ").match(/\b(\d+(?:\.\d+)?)\s*(قرص|اقراص|كبسولة|كبسولات|مل|مجم|جم|كيس|اكياس|امبول|tab|tabs|cap|caps|ml|mg|gm|g)\b/i);return m?m[0]:null;};
const candidates=new Map();
for(const x of additions){
 if(cancelled(x)||!x.name_ar||!(Number(x.price)>0))continue;
 const key=normalize(x.name_ar)+"|"+normalize(x.name_en||"");if(!key.replace(/[| ]/g,""))continue;
 const id=hash(key),url="https://adwya.org/medicines?page="+Number(x.page||1);
 candidates.set(id,{id,key,ar:String(x.name_ar).trim(),en:String(x.name_en||x.name_ar).trim(),category:x.category||"غير مصنف",form:x.form||inferForm(x.name_ar,x.name_en),manufacturer:x.manufacturer||null,active:x.active||null,pack:inferPack(x.name_ar,x.name_en),price:Number(x.price),date:"2026-12-25",source:sourceAdd,url,raw:x,history:[]});
}
for(const x of snapshots){
 if(cancelled(x)||!x.name_ar||!(Number(x.price)>0))continue;
 const key=normalize(x.name_ar);if(!key)continue;
 const id=hash(key),item={id,key,ar:String(x.name_ar).trim(),en:String(x.name_ar).trim(),category:x.name_en&&x.name_en!=="عام"?String(x.name_en):"غير مصنف",form:inferForm(x.name_ar),manufacturer:null,active:null,pack:inferPack(x.name_ar),price:Number(x.price),date:String(x.date||"2026-12-24"),source:sourceLog,url:String(x.source||"https://adwya.org/price-log"),raw:x};
 const prior=candidates.get(id);
 if(!prior)candidates.set(id,{...item,history:[]});
 else{prior.history.push(item);if(item.date>prior.date){prior.price=item.price;prior.date=item.date;prior.source=item.source;prior.url=item.url;}}
}
const items=[...candidates.values()];
if(!items.length)throw new Error("No eligible public catalogue candidates found");
const db=new pg.Client({connectionString:url,ssl:/sslmode=require|neon\.tech/i.test(url)?{rejectUnauthorized:false}:undefined});
await db.connect();let inserted=0,updated=0,observations=0,targets=0;
try{
 await db.query("begin");
 const branches=(await db.query("select id from branches where active and not is_test")).rows;
 if(!branches.length)throw new Error("No active non-test branches; refusing target creation");
 for(const x of items){
  const sku="PUB-"+x.id.slice(0,18).toUpperCase();
  const result=await db.query(`insert into products
   (sku,barcode,name_ar,name_en,form,unit,category,tax_rate,min_stock,active,pack_size,name_raw,name_ar_source,
    source_url,market_price,market_price_seen_on,seasonal_demo,catalogue_status,market_price_source,market_price_currency,
    manufacturer,active_ingredient)
   values($1,null,$2,$3,$4,$5,$6,0,0,false,$7,$8,'public-candidate',$9,$10,$11,false,'candidate',$12,'EGP',$13,$14)
   on conflict(sku) do update set
    market_price=case when excluded.market_price_seen_on>=coalesce(products.market_price_seen_on,'1900-01-01') then excluded.market_price else products.market_price end,
    market_price_seen_on=greatest(coalesce(products.market_price_seen_on,'1900-01-01'),excluded.market_price_seen_on),
    market_price_source=excluded.market_price_source,
    source_url=coalesce(products.source_url,excluded.source_url),
    manufacturer=coalesce(products.manufacturer,excluded.manufacturer),
    active_ingredient=coalesce(products.active_ingredient,excluded.active_ingredient)
   returning id,(xmax=0) as was_inserted`,
   [sku,x.ar,x.en,x.form,x.pack||x.form,x.category,x.pack,x.ar+" | "+x.en,x.url,x.price,x.date,x.source,x.manufacturer,x.active]);
  const productId=result.rows[0].id;if(result.rows[0].was_inserted)inserted++;else updated++;
  const addObservation=async(o)=>{const r=await db.query(`insert into product_market_price_history(product_id,source,source_url,observed_price,currency,observed_on,source_record)
   values($1,$2,$3,$4,'EGP',$5,$6::jsonb) on conflict do nothing returning id`,
   [productId,o.source,o.url,o.price,o.date,JSON.stringify(o.raw)]);observations+=r.rowCount;};
  await addObservation(x);for(const h of x.history)await addObservation(h);
  for(const b of branches){const r=await db.query(`insert into branch_product_stock_targets(product_id,branch_id,target_qty,source)
   values($1,$2,100,'public-catalogue-candidate') on conflict(product_id,branch_id) do nothing returning product_id`,[productId,b.id]);targets+=r.rowCount;}
 }
 await db.query("commit");
}catch(e){await db.query("rollback");throw e;}finally{await db.end();}
console.log(JSON.stringify({sourceFiles:["data/catalogue-additions-2026-12-25.json","data/catalogue-prices-2026-12-24.json"],candidateRows:items.length,inserted,updated,priceObservations:observations,branchTargetsCreated:targets,targetQtyPerCandidatePerBranch:100,cancelledExcluded:true,physicalStockCreated:0,branchSellingPricesChanged:0,newCandidatesInactive:true},null,2));
