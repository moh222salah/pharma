/**
 * One order for the branches, applied from a single list. His order of 12:57:
 * الجيزة، الشيخ زايد، الهرم، المهندسين، مدينة نصر، العبور، مدينتي، القاهرة الجديدة.
 * Each branch gets its position, and its code and receipt number follow that position, so the
 * number printed on a receipt is the branch's place in the list.
 *   DATABASE_URL=... node scripts/branch-order.mjs
 */
import pg from "pg";

const ORDER = [
  { match: "الجيزة", name_ar: "فرع الجيزة", name_en: "Giza", address: "القطا - بجوار طابونة جلال الشرقاوي" },
  { match: "الشيخ زايد", name_ar: "فرع الشيخ زايد", name_en: "Sheikh Zayed" },
  { match: "الهرم", name_ar: "فرع الهرم", name_en: "Haram" },
  { match: "المهندسين", name_ar: "فرع المهندسين", name_en: "Mohandessin" },
  { match: "مدينة نصر", name_ar: "فرع مدينة نصر", name_en: "Nasr City" },
  { match: "العبور", name_ar: "فرع العبور", name_en: "Obour" },
  { match: "مدينتي", name_ar: "فرع مدينتي", name_en: "Madinaty" },
  { match: "التجمع", name_ar: "فرع القاهرة الجديدة", name_en: "New Cairo" },
];

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }
const c = new pg.Client({ connectionString: url, ssl: url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined });
await c.connect();

const createMissing = process.argv.includes("--create-missing");
const branches = (await c.query(`select id, code, name_ar, short_code from branches where not is_test order by code`)).rows;

// Codes are unique, so the old ones are moved out of the way before the new ones are written:
// otherwise renaming B3 to B4 collides with a branch that has not moved yet.
await c.query(`update branches set code = 'tmp-' || id::text, short_code = null where not is_test`);

let changed = 0;
for (let i = 0; i < ORDER.length; i++) {
  const want = ORDER[i];
  const row = branches.find((b) => b.name_ar.includes(want.match) || (want.match === "التجمع" && /التجمع|القاهرة الجديدة/.test(b.name_ar)));
  const code = `B${i + 1}`;
  if (!row) {
    if (!createMissing) { console.log(`missing: ${want.match}`); continue; }
    await c.query(
      `insert into branches (code, short_code, sort_index, name_ar, name_en, address, active, is_test)
       values ($1,$1,$2,$3,$4,$5,true,false)`,
      [code, i + 1, want.name_ar, want.name_en, want.address ?? null],
    );
    changed++;
    continue;
  }
  await c.query(
    `update branches set code = $2, short_code = $2, sort_index = $3, name_ar = $4, name_en = coalesce(nullif($5,''), name_en), address = coalesce($6, address)
      where id = $1`,
    [row.id, code, i + 1, want.name_ar, want.name_en, want.address ?? null],
  );
  changed++;
}
// Anything not in the list keeps a place after it, in a stable order of its own.
await c.query(
  `update branches b set sort_index = 100 + s.rn
     from (select id, row_number() over (order by code) as rn from branches where sort_index = 0 and not is_test) s
    where b.id = s.id`,
);
const after = (await c.query(`select code, name_ar, sort_index from branches where not is_test order by sort_index, code`)).rows;
console.log(`updated ${changed}`);
for (const b of after) console.log(`${b.sort_index}\t${b.code}\t${b.name_ar}`);
await c.end();
