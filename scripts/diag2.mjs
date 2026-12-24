import pg from "pg"; import fs from "node:fs";
const db=new pg.Client({connectionString:fs.readFileSync("/tmp/pharma-db-url","utf8").trim(),ssl:{rejectUnauthorized:false}});
await db.connect();
const q=async(sql)=>(await db.query(sql)).rows;
console.log("BYDAY", JSON.stringify(await q(`select (s.created_at at time zone 'Africa/Cairo')::date d, b.code, count(*) n, sum(total)::text amt
 from sales s join branches b on b.id=s.branch_id where s.status<>'voided' and s.created_at >= '2026-12-22'
 group by 1,2 order by 1,2`)));
console.log("BADNAMES", JSON.stringify(await q(`select sku,name_ar,name_en,category from products where sku like 'PH-%' and (length(trim(name_ar))<6 or name_ar ~ '^[0-9 .%/-]+$' or name_ar !~ '[A-Za-z\\u0600-\\u06FF]') limit 12`)));
console.log("FORMS", JSON.stringify(await q(`select form, count(*)::int n from products where sku like 'PH-%' group by 1 order by n desc limit 8`)));
console.log("CATS", JSON.stringify(await q(`select category, count(*)::int n from products where sku like 'PH-%' group by 1 order by n desc limit 14`)));
await db.end();
