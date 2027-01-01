import { q } from "./db";

/* Migrations are applied by hand, and a deploy is not: the site can be running code whose tables or
   columns the database has never seen, and then a sale or تواصل fails with a 500. These are the
   additive migrations the live code cannot work without. Each is applied only when what it creates
   is missing, under one lock, and recorded so `npm run db:migrate` skips it. */

const column = (table: string, name: string) =>
  `exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = '${table}' and column_name = '${name}')`;

/* A step can carry its own SQL: a file read is right when the whole migration is being applied,
   but the bundle that runs on the host does not always ship the .sql files with it, and a repair
   that silently does nothing is worse than no repair at all. */
type Step = { file: string; present: string; sql?: string };

const STEPS: Step[] = [
  { file: "034_tawasul_messaging.sql", present: `to_regclass('chat_message_receipts') is not null` },
  { file: "035_payment_methods_instapay.sql", present: `exists (select 1 from pg_constraint where conname = 'sale_payments_method_check' and pg_get_constraintdef(oid) like '%instapay%')` },
  { file: "036_direct_sale.sql", present: column("sales", "direct") },
  { file: "037_chat_client_id.sql", present: column("chat_messages", "client_id") },
  { file: "038_perf_indexes.sql", present: `to_regclass('stock_movements_product_idx') is not null` },
  {
    file: "039_tawasul_list.sql",
    present: column("chat_members", "pinned_at"),
    sql: `alter table chat_members
            add column if not exists pinned_at timestamptz,
            add column if not exists archived_at timestamptz,
            add column if not exists favourite boolean not null default false;
          create index if not exists chat_messages_conv_created_idx on chat_messages (conversation_id, created_at desc);`,
  },
];

/** The names of the migrations whose work is not in the database. */
export async function missingMigrations(): Promise<Step[]> {
  const missing: Step[] = [];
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
  for (const step of await missingMigrations()) {
    const { file } = step;
    const sql = step.sql ?? (await readFile(path.join(process.cwd(), "db", "migrations", file), "utf8"));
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
