import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const pats = ["غرغة","سيرجنت","سرنجة","اموكس","أموكس","بيتادين","باراسيتامول","ميتفورمين"];
for (const p of pats) {
  const r = await c.query(`select sku, name_ar from products where name_ar like '%'||$1||'%'`, [p]);
  console.log(p, "->", r.rows.map(x=>x.sku+":"+x.name_ar).join(" ; ") || "(none)");
}
console.log("--- active demo shelf (non test sku)");
const d = await c.query(`select sku, name_ar, category, unit, form from products where active and sku not like 'BC-%' and sku not like 'DAY-%' and sku not like 'SURV-%' and sku not like 'INTG-%' and sku not like 'P-1%' order by category, name_ar`);
for (const r of d.rows) console.log(`${r.sku}\t${r.name_ar}\t[${r.category}]\tunit=${r.unit}\tform=${r.form}`);
console.log("--- test rows still active:", (await c.query(`select count(*)::int n from products where active and (sku like 'BC-%' or sku like 'DAY-%' or sku like 'SURV-%' or sku like 'INTG-%' or sku like 'P-1%' or name_ar like 'صنف %')`)).rows[0].n);
console.log("--- suppliers");
for (const r of (await c.query(`select name, active from suppliers order by name`)).rows) console.log((r.active?"A":"r"), r.name);
await c.end();
