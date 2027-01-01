import pg from "/tmp/pharma/node_modules/pg/lib/index.js";
import { readFileSync } from "node:fs";
const db = new pg.Client({ connectionString: readFileSync("/tmp/pharma-db-url","utf8").replace("&channel_binding=require","").trim(), ssl:{ rejectUnauthorized: false } });
await db.connect();

// One organization owns every row this script touches; the schema defaults to it.
await db.query("select set_config('app.org_id', $1, false)",
  [process.env.PHARMA_ORG_ID || "11111111-1111-4111-8111-111111111111"]);
/* A winter/January shelf for the Egyptian market, read from public pharmacy listings.
   Each row keeps the page it was read on and the price that page showed, so any of it can be
   checked. The selling price is deliberately NOT set: a market price is not his price. */
const SRC = {
  cold: "https://chefaa.com/eg-ar/categories/medications/cough-cold-allergy",
  vit:  "https://chefaa.com/eg-ar/categories/vitamins-supplements/vitamins-minerals",
  dev:  "https://chefaa.com/eg-ar/categories/health-care-devices/health-monitors",
};
const SEEN = "2026-12-26";
const items = [
  // cold, flu, cough, throat, nasal - the January counter in Egypt
  ["بانادول كولد اند فلو | 24 قرص", "Panadol Cold & Flu | 24 tabs", "ادوية البرد", 76, SRC.cold],
  ["برونشيكم شراب للكبار والأطفال | 100 مل", "Bronchicum syrup | 100 ml", "ادوية البرد", 99, SRC.cold],
  ["روتاهيلكس اكسترا أقراص استحلاب عسل وليمون | 24 قرص", "Rotahillex Extra honey & lemon lozenges | 24", "ادوية البرد", 150, SRC.cold],
  ["بانادول كومتركس | 20 قرص", "Comtrex | 20 tabs", "ادوية البرد", 62, SRC.cold],
  ["أوتريفين قطرة للأنف للكبار | 15 مل", "Otrivin nasal drops adult | 15 ml", "ادوية البرد", 24, SRC.cold],
  ["كونجستال أقراص | 20 قرص", "Congestal tabs | 20", "ادوية البرد", 50, SRC.cold],
  ["أوبلكس-ن شراب للكحة وطارد للبلغم | 125 مل", "Uplex-N cough syrup | 125 ml", "ادوية البرد", 31, SRC.cold],
  // vitamins and immunity
  ["سي زنك مكمل غذائي لدعم المناعة | 30 كبسولة", "C Zinc immunity | 30 caps", "ادوية فيتامينات", 110, SRC.vit],
  ["سانسو سي بلس 900 مجم فيتامين سي | 28 قرص", "Sanso C Plus 900mg | 28 tabs", "ادوية فيتامينات", 190, SRC.vit],
  ["دوزوفا وومان ماكس فيتامينات | 30 قرص", "Dozova Woman Max | 30 tabs", "ادوية فيتامينات", 260, SRC.vit],
  ["دوزوفا مان ماكس فيتامينات | 30 قرص", "Dozova Man Max | 30 tabs", "ادوية فيتامينات", 260, SRC.vit],
  ["يوميجا دي | 20 كبسولة", "Yomega D | 20 caps", "ادوية فيتامينات", 155, SRC.vit],
  ["يوريتانز برايد مركب مغنيسيوم 400 مجم | 120 كبسولة", "Uritans Pride magnesium 400mg | 120 caps", "ادوية فيتامينات", 1327, SRC.vit],
  ["يو بي ام اميون 375 مجم | 30 كبسولة", "UBM Immune 375mg | 30 caps", "ادوية فيتامينات", 275, SRC.vit],
  // devices and consumables for a winter chest
  ["ميزان حرارة زئبقي طبي كبير | 1 قطعة", "Clinical mercury thermometer, large | 1 pc", "مستلزمات طبية", 100, SRC.dev],
  ["ميديل ترمومتر أمامي بدون لمس | 1 قطعة", "Medil non-contact forehead thermometer | 1 pc", "مستلزمات طبية", 2200, SRC.dev],
  ["يونكر جهاز قياس تشبع الأكسجين في الدم", "Yonker pulse oximeter", "مستلزمات طبية", 410, SRC.dev],
  ["ميديل مراقبة ضغط الدم", "Medil blood pressure monitor", "مستلزمات طبية", 2500, SRC.dev],
];

let order = -50;
let made = 0;
for (const [ar, en, cat, market, src] of items) {
  const sku = `SEASON-${String(made + 1).padStart(2, "0")}`;
  const exists = await db.query(`select 1 from products where sku = $1`, [sku]);
  if (exists.rowCount) { order += 1; continue; }
  await db.query(
    `insert into products (sku, name_ar, name_en, category, tax_rate, min_stock, active, favourite,
                           sort_order, seasonal_demo, source_url, market_price, market_price_seen_on)
     values ($1,$2,$3,$4,0,0,true,false,$5,true,$6,$7,$8)`,
    [sku, ar, en, cat, order, src, market, SEEN],
  );
  order += 1; made += 1;
}
const { rows } = await db.query(`select sku, name_ar, market_price, sort_order from products where seasonal_demo order by sort_order`);
console.log(JSON.stringify({ inserted: made, total_seasonal: rows.length, first: rows.slice(0, 4) }, null, 1));
await db.end();
