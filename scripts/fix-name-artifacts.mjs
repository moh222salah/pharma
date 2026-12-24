/* Repairs the scrape artifacts in the imported catalogue names and keeps the imported string.
   Rules, as ordered:
   - ".mg" / " .mg" / ".60mg" lose the stray dot: a period before a unit or a digit is not a decimal.
   - "cov-ersyl" loses the hyphen when both sides are lowercase fragments; real compounds with a
     capitalised side (Co-Diovan) and a short allowlist keep theirs.
   - "&amp;" becomes "&", double spaces collapse, trailing punctuation goes. */
import pg from "pg"; import fs from "node:fs";
const db = new pg.Client({ connectionString: fs.readFileSync("/tmp/pharma-db-url","utf8").trim(), ssl:{rejectUnauthorized:false} });
await db.connect();
await db.query(fs.readFileSync("db/migrations/018_catalogue_name_raw.sql","utf8"));

const UNITS = "mg|mcg|ml|gm|g|kg|iu|i\\.u|%|tab|tabs|caps|cap|susp|syrup|syr|drop|drops|vial|amp|sachet";
const KEEP_HYPHEN = new Set(["co-divan","co-amoxiclav","co-diovan","ez-care","articu-safe","s.r","x-ray","b-12","b-6","d-3"]);

function clean(input) {
  let s = String(input ?? "");
  s = s.replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"');
  // a dot before a unit or a digit, when it is not a decimal point
  s = s.replace(new RegExp(`(?<=[\\d\\s])\\.\\s*(?=(?:${UNITS})\\b)`, "gi"), " ");
  s = s.replace(new RegExp(`\\.(?=(?:${UNITS})\\b)`, "gi"), " ");
  s = s.replace(/(?<!\d)\.(?=\d)/g, " ");
  // a stray dot at the very start of a token
  s = s.replace(/\s\.\s*/g, " ");
  // hyphens inside a word: both sides lowercase fragments, unless the word is a kept compound
  s = s.replace(/([A-Za-z]+)-([A-Za-z]+)/g, (m, a, b) => {
    if (KEEP_HYPHEN.has(m.toLowerCase())) return m;
    if (/[A-Z]/.test(a) || /[A-Z]/.test(b)) return m;   // Co-Diovan keeps its hyphen
    return `${a}${b}`;
  });
  s = s.replace(/\s{2,}/g, " ").trim();
  s = s.replace(/[.,;:\-–]+$/g, "").trim();
  return s;
}

const { rows } = await db.query(`select id, sku, name_ar, name_en, name_raw from products where sku like 'PH-%' order by sku`);
const updates = [];
for (const r of rows) {
  const ar = clean(r.name_ar), en = clean(r.name_en);
  const raw = r.name_raw ?? `${r.name_ar} || ${r.name_en}`;
  if (ar !== r.name_ar || en !== r.name_en || r.name_raw === null) updates.push({ id: r.id, name_ar: ar, name_en: en, name_raw: raw, before_ar: r.name_ar });
}
if (updates.length) {
  await db.query(`update products p set name_ar=x.name_ar, name_en=x.name_en, name_raw=x.name_raw
    from jsonb_to_recordset($1::jsonb) as x(id uuid, name_ar text, name_en text, name_raw text) where p.id=x.id`,
    [JSON.stringify(updates.map(({ before_ar, ...u }) => u))]);
}
const sample = updates.filter(u => u.before_ar !== u.name_ar).slice(0, 20).map(u => `${u.before_ar}  ->  ${u.name_ar}`);
const left = await db.query(`select count(*)::int n from products where sku like 'PH-%' and (name_ar ~ '\\.\\s*(mg|ml|gm|tab|caps)' or name_ar ~ '[a-z]-[a-z]' or name_ar ~ '&amp;' or name_ar ~ '  ')`);
console.log(JSON.stringify({ changed: updates.length, remaining: left.rows[0].n, sample }, null, 1));
await db.end();
