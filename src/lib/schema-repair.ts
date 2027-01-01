import { systemQ } from "./system-db";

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
  {
    file: "040_tawasul_rich.sql",
    present: column("chat_messages", "reply_to_id"),
    sql: `alter table chat_messages
            add column if not exists reply_to_id uuid references chat_messages(id) on delete set null,
            add column if not exists link_preview jsonb;
          alter table chat_messages drop constraint if exists chat_messages_message_type_check;
          alter table chat_messages add constraint chat_messages_message_type_check
            check (message_type in ('text','product','announcement','voice','photo','file'));
          alter table chat_attachments
            add column if not exists bytes bytea,
            add column if not exists duration_ms integer,
            add column if not exists peaks jsonb,
            add column if not exists width integer,
            add column if not exists height integer;
          alter table chat_attachments alter column storage_key drop not null;
          alter table chat_attachments alter column message_id drop not null;
          create table if not exists chat_reactions (
            message_id uuid not null references chat_messages(id) on delete cascade,
            user_id uuid not null references users(id) on delete cascade,
            emoji text not null check (char_length(emoji) between 1 and 8),
            created_at timestamptz not null default now(),
            primary key (message_id, user_id));
          create table if not exists chat_presence (
            conversation_id uuid not null references chat_conversations(id) on delete cascade,
            user_id uuid not null references users(id) on delete cascade,
            typing_at timestamptz,
            seen_at timestamptz not null default now(),
            primary key (conversation_id, user_id));`,
  },
  {
    file: "041_tawasul_media_nullable.sql",
    present: `exists (select 1 from information_schema.columns where table_schema = current_schema()
                 and table_name = 'chat_attachments' and column_name = 'message_id' and is_nullable = 'YES')`,
    sql: `alter table chat_attachments alter column message_id drop not null;`,
  },
  {
    file: "043_user_avatar.sql",
    present: `exists (select 1 from information_schema.columns where table_schema = current_schema()
                 and table_name = 'users' and column_name = 'avatar_url')`,
  },
  {
    // Search is a substring match over every message; the trigram indexes make it an index lookup
    // instead of a scan that grows with the shop's history.
    file: "042_chat_search_trgm.sql",
    present: `exists (select 1 from pg_indexes where schemaname = current_schema()
                 and indexname = 'chat_messages_body_trgm')`,
  },
];

/** The names of the migrations whose work is not in the database. */
export async function missingMigrations(): Promise<Step[]> {
  const missing: Step[] = [];
  for (const step of STEPS) {
    const [row] = await systemQ<{ ok: boolean }>(`select ${step.present} as ok`);
    if (!row?.ok) missing.push(step);
  }
  return missing;
}

export async function repairSchema(): Promise<void> {
  if (!(await missingMigrations()).length) return;
  const { readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const { systemTx } = await import("./system-db");
  for (const step of await missingMigrations()) {
    const { file } = step;
    const sql = step.sql ?? (await readFile(path.join(process.cwd(), "db", "migrations", file), "utf8"));
    await systemTx(async (c) => {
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
