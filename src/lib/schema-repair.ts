import { q } from "./db";

/* Migrations are applied by hand, and a deploy is not: the site can be running code whose tables or
   columns the database has never seen, and then a sale or تواصل fails with a 500. These are the
   additive migrations the live code cannot work without. Each is applied only when what it creates
   is missing, under one lock, and recorded so `npm run db:migrate` skips it. */

const column = (table: string, name: string) =>
  `exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = '${table}' and column_name = '${name}')`;

const STEPS = [
  { file: "034_tawasul_messaging.sql", present: `to_regclass('chat_message_receipts') is not null` },
  { file: "035_payment_methods_instapay.sql", present: `exists (select 1 from pg_constraint where conname = 'sale_payments_method_check' and pg_get_constraintdef(oid) like '%instapay%')` },
  { file: "036_direct_sale.sql", present: column("sales", "direct") },
  { file: "037_chat_client_id.sql", present: column("chat_messages", "client_id") },
  { file: "038_perf_indexes.sql", present: `to_regclass('stock_movements_product_idx') is not null` },
  { file: "039_tawasul_features.sql", present: `to_regclass('chat_presence') is not null` },
];

/** The names of the migrations whose work is not in the database. */
export async function missingMigrations(): Promise<{ file: string }[]> {
  const missing = [];
  for (const step of STEPS) {
    const [row] = await q<{ ok: boolean }>(`select ${step.present} as ok`);
    if (!row?.ok) missing.push(step);
  }
  return missing;
}

export async function repairSchema(): Promise<void> {
  if (!(await missingMigrations()).length) return;
  const { readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const { tx } = await import("./db");
  for (const { file } of await missingMigrations()) {
    const sql = await readFile(path.join(process.cwd(), "db", "migrations", file), "utf8");
    await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('pharma-schema-repair'))`);
      const step = STEPS.find((s) => s.file === file)!;
      const { rows } = await c.query(`select ${step.present} as ok`);
      if (rows[0]?.ok) return;
      await c.query(sql);
      await c.query(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
      await c.query(`insert into schema_migrations (name) values ($1) on conflict do nothing`, [file]);
      console.log("schema repaired:", file);
    });
  }
}
