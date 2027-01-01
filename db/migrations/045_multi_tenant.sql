-- 044_multi_tenant.sql — real multi-tenant isolation
--
-- Every organization owns its rows, and the database itself refuses to hand one organization's row
-- to another. Four layers, each one able to stop a leak on its own:
--
--   1. Ownership.  organizations is the tenant list; every tenant table carries org_id, NOT NULL,
--      defaulting to app_current_org(). A write with no organization context cannot land anywhere.
--   2. Row-Level Security.  Enabled and FORCED on all 48 tenant tables, keyed on the
--      app.org_id setting. The application connects through the non-owner role pharma_app, which
--      cannot bypass RLS, so a query that forgets its WHERE clause returns nothing, not everything.
--   3. Referential containment.  Every foreign key between tenant tables is composite on
--      (org_id, ...): a sale in one organization cannot point at a product in another, even if the
--      application is handed a foreign id.
--   4. Per-organization identity.  users.email, products.sku, branches.code, settings.key and every
--      document number are unique inside an organization, not across the world.
--
-- The migration is additive: no column is dropped, no row is deleted, and 044_multi_tenant.down.sql
-- puts the schema back exactly as it was. The existing shop becomes the organization `11111111-1111-4111-8111-111111111111`.

-- ---------------------------------------------------------------------------------------------
-- 0. The organization of the current request, as the database reads it.
-- ---------------------------------------------------------------------------------------------

create or replace function app_current_org() returns uuid
language sql stable parallel safe as $$
  select nullif(current_setting('app.org_id', true), '')::uuid
$$;

comment on function app_current_org() is
  'The organization of the request in flight. Empty or unset means no organization, which matches no row anywhere.';

create or replace function app_current_user() returns uuid
language sql stable parallel safe as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- ---------------------------------------------------------------------------------------------
-- 1. The organizations themselves.
-- ---------------------------------------------------------------------------------------------

create table if not exists organizations (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name        text not null,
  status      text not null default 'active' check (status in ('active', 'suspended')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table organizations is
  'One row per institution. Every other tenant table points here with org_id, and RLS compares that column with app_current_org().';

insert into organizations (id, slug, name, created_at)
values ('11111111-1111-4111-8111-111111111111', 'pharma', 'Pharma', now())
on conflict (id) do nothing;

alter table users add column if not exists platform_admin boolean not null default false;
comment on column users.platform_admin is
  'May create and list organizations. Held by the account that owns the installation, not by every owner of a shop.';


-- ---------------------------------------------------------------------------------------------
-- 2. Ownership on every tenant table.
-- ---------------------------------------------------------------------------------------------

do $$
declare
  legacy constant uuid := '11111111-1111-4111-8111-111111111111';
  t text;
  tables text[] := array[

    'audit_log',
    'batches',
    'branch_counters',
    'branches',
    'cash_movements',
    'change_feed',
    'chat_attachments',
    'chat_conversations',
    'chat_members',
    'chat_message_receipts',
    'chat_messages',
    'chat_presence',
    'chat_reactions',
    'controlled_register',
    'customer_ledger',
    'customer_prescriptions',
    'customers',
    'devices',
    'integration_queue',
    'integration_runs',
    'invoice_sequences',
    'loyalty_settings',
    'points_ledger',
    'print_jobs',
    'product_prices',
    'products',
    'purchase_lines',
    'purchases',
    'return_lines',
    'returns',
    'role_permissions',
    'roles',
    'sale_line_batches',
    'sale_lines',
    'sale_payments',
    'sales',
    'sessions',
    'settings',
    'shifts',
    'stock_movements',
    'suppliers',
    'sync_conflicts',
    'sync_ops',
    'terminals',
    'transfer_lines',
    'transfers',
    'user_permissions',
    'users'
  ];
begin
  foreach t in array tables loop
    execute format('alter table %I add column if not exists org_id uuid not null default %L references organizations(id)', t, legacy);
    execute format('alter table %I alter column org_id set default app_current_org()', t);
    execute format('create index if not exists %I on %I (org_id)', t || '_org_idx', t);
  end loop;
end $$;

-- The one account that already runs the installation may create organizations; nobody else may.
update users set platform_admin = true where role = 'owner' and org_id = '11111111-1111-4111-8111-111111111111';

-- ---------------------------------------------------------------------------------------------
-- 3. Identity is per organization.
-- ---------------------------------------------------------------------------------------------

alter table users drop constraint if exists users_email_key;
create unique index if not exists users_org_email_key on users (org_id, lower(email));

alter table products drop constraint if exists products_sku_key;
create unique index if not exists products_org_sku_key on products (org_id, sku);

alter table branches drop constraint if exists branches_code_key;
create unique index if not exists branches_org_code_key on branches (org_id, code);
drop index if exists branches_short_code_key;
create unique index if not exists branches_org_short_code_key on branches (org_id, short_code) where short_code is not null;

create unique index if not exists settings_org_key_key on settings (org_id, key);

alter table purchases drop constraint if exists purchases_number_key;
create unique index if not exists purchases_org_number_key on purchases (org_id, number);

alter table transfers drop constraint if exists transfers_number_key;
create unique index if not exists transfers_org_number_key on transfers (org_id, number);

alter table chat_conversations drop constraint if exists chat_conversations_direct_key_key;
create unique index if not exists chat_conversations_org_direct_key on chat_conversations (org_id, direct_key);

alter table terminals drop constraint if exists terminals_device_key_key;
create unique index if not exists terminals_org_device_key on terminals (org_id, device_key);

alter table integration_queue drop constraint if exists integration_queue_channel_ref_type_ref_id_key;
create unique index if not exists integration_queue_org_ref_key on integration_queue (org_id, channel, ref_type, ref_id);

alter table points_ledger drop constraint if exists points_ledger_idempotency_key_key;
create unique index if not exists points_ledger_org_idempotency_key on points_ledger (org_id, idempotency_key);

alter table cash_movements drop constraint if exists cash_movements_client_id_key;
create unique index if not exists cash_movements_org_client_id_key on cash_movements (org_id, client_id);

alter table returns drop constraint if exists returns_client_id_key;
create unique index if not exists returns_org_client_id_key on returns (org_id, client_id);

alter table sales drop constraint if exists sales_client_id_key;
create unique index if not exists sales_org_client_id_key on sales (org_id, client_id);

drop index if exists customers_phone_key;
create unique index if not exists customers_org_phone_key on customers (org_id, phone) where phone is not null;
drop index if exists customers_org_phone_idx;
create unique index if not exists customers_org_phone_norm_idx on customers (org_id, organization, phone_norm)
  where phone_norm is not null and merged_into is null;

-- Roles are the shop's own: a manager role edited in one organization never changes another's.
alter table users drop constraint if exists users_role_fkey;
alter table role_permissions drop constraint if exists role_permissions_role_key_fkey;
alter table role_permissions drop constraint if exists role_permissions_pkey;
alter table roles drop constraint if exists roles_pkey;
alter table roles add constraint roles_pkey primary key (org_id, key);
alter table role_permissions add constraint role_permissions_pkey primary key (org_id, role_key, perm);
alter table role_permissions add constraint role_permissions_role_key_fkey
  foreign key (org_id, role_key) references roles (org_id, key) on delete cascade;

-- Two tables were keyed by a natural key that is now the shop's own: the settings bag and the
-- loyalty rules. Without this, the second organization could not hold a setting at all.
alter table settings drop constraint if exists settings_pkey;
alter table settings add constraint settings_pkey primary key (org_id, key);
alter table loyalty_settings drop constraint if exists loyalty_settings_pkey;
alter table loyalty_settings add constraint loyalty_settings_pkey primary key (org_id, organization);

-- ---------------------------------------------------------------------------------------------
-- 4. Referential containment: every tenant foreign key carries the organization.
-- ---------------------------------------------------------------------------------------------

-- Parents need a key on (org_id, ...) before a child can point at it.
alter table batches add constraint batches_org_id_key unique (org_id, id);
alter table branches add constraint branches_org_id_key unique (org_id, id);
alter table chat_conversations add constraint chat_conversations_org_id_key unique (org_id, id);
alter table chat_messages add constraint chat_messages_org_id_key unique (org_id, id);
alter table customers add constraint customers_org_id_key unique (org_id, id);
alter table products add constraint products_org_id_key unique (org_id, id);
alter table purchases add constraint purchases_org_id_key unique (org_id, id);
alter table returns add constraint returns_org_id_key unique (org_id, id);
alter table sale_lines add constraint sale_lines_org_id_key unique (org_id, id);
alter table sales add constraint sales_org_id_key unique (org_id, id);
alter table shifts add constraint shifts_org_id_key unique (org_id, id);
alter table suppliers add constraint suppliers_org_id_key unique (org_id, id);
alter table transfers add constraint transfers_org_id_key unique (org_id, id);
alter table users add constraint users_org_id_key unique (org_id, id);


-- batches
alter table batches drop constraint if exists batches_branch_id_fkey;
alter table batches add constraint batches_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id) on delete cascade;
alter table batches drop constraint if exists batches_product_id_fkey;
alter table batches add constraint batches_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id) on delete cascade;

-- branch_counters
alter table branch_counters drop constraint if exists branch_counters_branch_id_fkey;
alter table branch_counters add constraint branch_counters_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id) on delete cascade;

-- cash_movements
alter table cash_movements drop constraint if exists cash_movements_branch_id_fkey;
alter table cash_movements add constraint cash_movements_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table cash_movements drop constraint if exists cash_movements_created_by_fkey;
alter table cash_movements add constraint cash_movements_created_by_fkey_tenant foreign key (org_id, created_by) references users (org_id, id);
alter table cash_movements drop constraint if exists cash_movements_shift_id_fkey;
alter table cash_movements add constraint cash_movements_shift_id_fkey_tenant foreign key (org_id, shift_id) references shifts (org_id, id);

-- chat_attachments
alter table chat_attachments drop constraint if exists chat_attachments_message_id_fkey;
alter table chat_attachments add constraint chat_attachments_message_id_fkey_tenant foreign key (org_id, message_id) references chat_messages (org_id, id) on delete cascade;

-- chat_conversations
alter table chat_conversations drop constraint if exists chat_conversations_created_by_fkey;
alter table chat_conversations add constraint chat_conversations_created_by_fkey_tenant foreign key (org_id, created_by) references users (org_id, id);

-- chat_members
alter table chat_members drop constraint if exists chat_members_conversation_id_fkey;
alter table chat_members add constraint chat_members_conversation_id_fkey_tenant foreign key (org_id, conversation_id) references chat_conversations (org_id, id) on delete cascade;
alter table chat_members drop constraint if exists chat_members_user_id_fkey;
alter table chat_members add constraint chat_members_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id) on delete cascade;

-- chat_message_receipts
alter table chat_message_receipts drop constraint if exists chat_message_receipts_message_id_fkey;
alter table chat_message_receipts add constraint chat_message_receipts_message_id_fkey_tenant foreign key (org_id, message_id) references chat_messages (org_id, id) on delete cascade;
alter table chat_message_receipts drop constraint if exists chat_message_receipts_user_id_fkey;
alter table chat_message_receipts add constraint chat_message_receipts_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id) on delete cascade;

-- chat_messages
alter table chat_messages drop constraint if exists chat_messages_conversation_id_fkey;
alter table chat_messages add constraint chat_messages_conversation_id_fkey_tenant foreign key (org_id, conversation_id) references chat_conversations (org_id, id) on delete cascade;
alter table chat_messages drop constraint if exists chat_messages_product_id_fkey;
alter table chat_messages add constraint chat_messages_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id) on delete set null;
alter table chat_messages drop constraint if exists chat_messages_reply_to_id_fkey;
alter table chat_messages add constraint chat_messages_reply_to_id_fkey_tenant foreign key (org_id, reply_to_id) references chat_messages (org_id, id) on delete set null;
alter table chat_messages drop constraint if exists chat_messages_sender_id_fkey;
alter table chat_messages add constraint chat_messages_sender_id_fkey_tenant foreign key (org_id, sender_id) references users (org_id, id);

-- chat_presence
alter table chat_presence drop constraint if exists chat_presence_conversation_id_fkey;
alter table chat_presence add constraint chat_presence_conversation_id_fkey_tenant foreign key (org_id, conversation_id) references chat_conversations (org_id, id) on delete cascade;
alter table chat_presence drop constraint if exists chat_presence_user_id_fkey;
alter table chat_presence add constraint chat_presence_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id) on delete cascade;

-- chat_reactions
alter table chat_reactions drop constraint if exists chat_reactions_message_id_fkey;
alter table chat_reactions add constraint chat_reactions_message_id_fkey_tenant foreign key (org_id, message_id) references chat_messages (org_id, id) on delete cascade;
alter table chat_reactions drop constraint if exists chat_reactions_user_id_fkey;
alter table chat_reactions add constraint chat_reactions_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id) on delete cascade;

-- controlled_register
alter table controlled_register drop constraint if exists controlled_register_batch_id_fkey;
alter table controlled_register add constraint controlled_register_batch_id_fkey_tenant foreign key (org_id, batch_id) references batches (org_id, id);
alter table controlled_register drop constraint if exists controlled_register_branch_id_fkey;
alter table controlled_register add constraint controlled_register_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table controlled_register drop constraint if exists controlled_register_dispensed_by_fkey;
alter table controlled_register add constraint controlled_register_dispensed_by_fkey_tenant foreign key (org_id, dispensed_by) references users (org_id, id);
alter table controlled_register drop constraint if exists controlled_register_product_id_fkey;
alter table controlled_register add constraint controlled_register_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id);
alter table controlled_register drop constraint if exists controlled_register_sale_id_fkey;
alter table controlled_register add constraint controlled_register_sale_id_fkey_tenant foreign key (org_id, sale_id) references sales (org_id, id);
alter table controlled_register drop constraint if exists controlled_register_sale_line_id_fkey;
alter table controlled_register add constraint controlled_register_sale_line_id_fkey_tenant foreign key (org_id, sale_line_id) references sale_lines (org_id, id);

-- customer_ledger
alter table customer_ledger drop constraint if exists customer_ledger_created_by_fkey;
alter table customer_ledger add constraint customer_ledger_created_by_fkey_tenant foreign key (org_id, created_by) references users (org_id, id);
alter table customer_ledger drop constraint if exists customer_ledger_customer_id_fkey;
alter table customer_ledger add constraint customer_ledger_customer_id_fkey_tenant foreign key (org_id, customer_id) references customers (org_id, id) on delete cascade;
alter table customer_ledger drop constraint if exists customer_ledger_sale_id_fkey;
alter table customer_ledger add constraint customer_ledger_sale_id_fkey_tenant foreign key (org_id, sale_id) references sales (org_id, id);

-- customer_prescriptions
alter table customer_prescriptions drop constraint if exists customer_prescriptions_customer_id_fkey;
alter table customer_prescriptions add constraint customer_prescriptions_customer_id_fkey_tenant foreign key (org_id, customer_id) references customers (org_id, id) on delete cascade;

-- customers
alter table customers drop constraint if exists customers_merged_into_fkey;
alter table customers add constraint customers_merged_into_fkey_tenant foreign key (org_id, merged_into) references customers (org_id, id);

-- devices
alter table devices drop constraint if exists devices_branch_id_fkey;
alter table devices add constraint devices_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);

-- invoice_sequences
alter table invoice_sequences drop constraint if exists invoice_sequences_branch_id_fkey;
alter table invoice_sequences add constraint invoice_sequences_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id) on delete cascade;

-- points_ledger
alter table points_ledger drop constraint if exists points_ledger_customer_id_fkey;
alter table points_ledger add constraint points_ledger_customer_id_fkey_tenant foreign key (org_id, customer_id) references customers (org_id, id) on delete cascade;

-- print_jobs
alter table print_jobs drop constraint if exists print_jobs_branch_id_fkey;
alter table print_jobs add constraint print_jobs_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table print_jobs drop constraint if exists print_jobs_created_by_fkey;
alter table print_jobs add constraint print_jobs_created_by_fkey_tenant foreign key (org_id, created_by) references users (org_id, id);
alter table print_jobs drop constraint if exists print_jobs_printed_by_fkey;
alter table print_jobs add constraint print_jobs_printed_by_fkey_tenant foreign key (org_id, printed_by) references users (org_id, id);

-- product_prices
alter table product_prices drop constraint if exists product_prices_branch_id_fkey;
alter table product_prices add constraint product_prices_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id) on delete cascade;
alter table product_prices drop constraint if exists product_prices_product_id_fkey;
alter table product_prices add constraint product_prices_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id) on delete cascade;

-- purchase_lines
alter table purchase_lines drop constraint if exists purchase_lines_product_id_fkey;
alter table purchase_lines add constraint purchase_lines_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id);
alter table purchase_lines drop constraint if exists purchase_lines_purchase_id_fkey;
alter table purchase_lines add constraint purchase_lines_purchase_id_fkey_tenant foreign key (org_id, purchase_id) references purchases (org_id, id) on delete cascade;

-- purchases
alter table purchases drop constraint if exists purchases_branch_id_fkey;
alter table purchases add constraint purchases_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table purchases drop constraint if exists purchases_created_by_fkey;
alter table purchases add constraint purchases_created_by_fkey_tenant foreign key (org_id, created_by) references users (org_id, id);
alter table purchases drop constraint if exists purchases_supplier_id_fkey;
alter table purchases add constraint purchases_supplier_id_fkey_tenant foreign key (org_id, supplier_id) references suppliers (org_id, id);

-- return_lines
alter table return_lines drop constraint if exists return_lines_batch_id_fkey;
alter table return_lines add constraint return_lines_batch_id_fkey_tenant foreign key (org_id, batch_id) references batches (org_id, id);
alter table return_lines drop constraint if exists return_lines_product_id_fkey;
alter table return_lines add constraint return_lines_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id);
alter table return_lines drop constraint if exists return_lines_return_id_fkey;
alter table return_lines add constraint return_lines_return_id_fkey_tenant foreign key (org_id, return_id) references returns (org_id, id) on delete cascade;
alter table return_lines drop constraint if exists return_lines_sale_line_id_fkey;
alter table return_lines add constraint return_lines_sale_line_id_fkey_tenant foreign key (org_id, sale_line_id) references sale_lines (org_id, id);

-- returns
alter table returns drop constraint if exists returns_branch_id_fkey;
alter table returns add constraint returns_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table returns drop constraint if exists returns_sale_id_fkey;
alter table returns add constraint returns_sale_id_fkey_tenant foreign key (org_id, sale_id) references sales (org_id, id);
alter table returns drop constraint if exists returns_user_id_fkey;
alter table returns add constraint returns_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id);

-- sale_line_batches
alter table sale_line_batches drop constraint if exists sale_line_batches_batch_id_fkey;
alter table sale_line_batches add constraint sale_line_batches_batch_id_fkey_tenant foreign key (org_id, batch_id) references batches (org_id, id);
alter table sale_line_batches drop constraint if exists sale_line_batches_sale_line_id_fkey;
alter table sale_line_batches add constraint sale_line_batches_sale_line_id_fkey_tenant foreign key (org_id, sale_line_id) references sale_lines (org_id, id) on delete cascade;

-- sale_lines
alter table sale_lines drop constraint if exists sale_lines_batch_id_fkey;
alter table sale_lines add constraint sale_lines_batch_id_fkey_tenant foreign key (org_id, batch_id) references batches (org_id, id);
alter table sale_lines drop constraint if exists sale_lines_product_id_fkey;
alter table sale_lines add constraint sale_lines_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id);
alter table sale_lines drop constraint if exists sale_lines_sale_id_fkey;
alter table sale_lines add constraint sale_lines_sale_id_fkey_tenant foreign key (org_id, sale_id) references sales (org_id, id) on delete cascade;

-- sale_payments
alter table sale_payments drop constraint if exists sale_payments_sale_id_fkey;
alter table sale_payments add constraint sale_payments_sale_id_fkey_tenant foreign key (org_id, sale_id) references sales (org_id, id) on delete cascade;

-- sales
alter table sales drop constraint if exists sales_branch_id_fkey;
alter table sales add constraint sales_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table sales drop constraint if exists sales_cashier_id_fkey;
alter table sales add constraint sales_cashier_id_fkey_tenant foreign key (org_id, cashier_id) references users (org_id, id);
alter table sales drop constraint if exists sales_customer_id_fkey;
alter table sales add constraint sales_customer_id_fkey_tenant foreign key (org_id, customer_id) references customers (org_id, id);
alter table sales drop constraint if exists sales_direct_by_fkey;
alter table sales add constraint sales_direct_by_fkey_tenant foreign key (org_id, direct_by) references users (org_id, id);
alter table sales drop constraint if exists sales_shift_id_fkey;
alter table sales add constraint sales_shift_id_fkey_tenant foreign key (org_id, shift_id) references shifts (org_id, id);

-- sessions
alter table sessions drop constraint if exists sessions_impersonated_by_fkey;
alter table sessions add constraint sessions_impersonated_by_fkey_tenant foreign key (org_id, impersonated_by) references users (org_id, id);
alter table sessions drop constraint if exists sessions_user_id_fkey;
alter table sessions add constraint sessions_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id) on delete cascade;

-- shifts
alter table shifts drop constraint if exists shifts_branch_id_fkey;
alter table shifts add constraint shifts_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table shifts drop constraint if exists shifts_user_id_fkey;
alter table shifts add constraint shifts_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id);

-- stock_movements
alter table stock_movements drop constraint if exists stock_movements_batch_id_fkey;
alter table stock_movements add constraint stock_movements_batch_id_fkey_tenant foreign key (org_id, batch_id) references batches (org_id, id);
alter table stock_movements drop constraint if exists stock_movements_branch_id_fkey;
alter table stock_movements add constraint stock_movements_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table stock_movements drop constraint if exists stock_movements_created_by_fkey;
alter table stock_movements add constraint stock_movements_created_by_fkey_tenant foreign key (org_id, created_by) references users (org_id, id);
alter table stock_movements drop constraint if exists stock_movements_product_id_fkey;
alter table stock_movements add constraint stock_movements_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id);

-- sync_conflicts
alter table sync_conflicts drop constraint if exists sync_conflicts_branch_id_fkey;
alter table sync_conflicts add constraint sync_conflicts_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table sync_conflicts drop constraint if exists sync_conflicts_resolved_by_fkey;
alter table sync_conflicts add constraint sync_conflicts_resolved_by_fkey_tenant foreign key (org_id, resolved_by) references users (org_id, id);

-- terminals
alter table terminals drop constraint if exists terminals_branch_id_fkey;
alter table terminals add constraint terminals_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id) on delete cascade;

-- transfer_lines
alter table transfer_lines drop constraint if exists transfer_lines_product_id_fkey;
alter table transfer_lines add constraint transfer_lines_product_id_fkey_tenant foreign key (org_id, product_id) references products (org_id, id);
alter table transfer_lines drop constraint if exists transfer_lines_transfer_id_fkey;
alter table transfer_lines add constraint transfer_lines_transfer_id_fkey_tenant foreign key (org_id, transfer_id) references transfers (org_id, id) on delete cascade;

-- transfers
alter table transfers drop constraint if exists transfers_from_branch_fkey;
alter table transfers add constraint transfers_from_branch_fkey_tenant foreign key (org_id, from_branch) references branches (org_id, id);
alter table transfers drop constraint if exists transfers_received_by_fkey;
alter table transfers add constraint transfers_received_by_fkey_tenant foreign key (org_id, received_by) references users (org_id, id);
alter table transfers drop constraint if exists transfers_sent_by_fkey;
alter table transfers add constraint transfers_sent_by_fkey_tenant foreign key (org_id, sent_by) references users (org_id, id);
alter table transfers drop constraint if exists transfers_to_branch_fkey;
alter table transfers add constraint transfers_to_branch_fkey_tenant foreign key (org_id, to_branch) references branches (org_id, id);

-- user_permissions
alter table user_permissions drop constraint if exists user_permissions_user_id_fkey;
alter table user_permissions add constraint user_permissions_user_id_fkey_tenant foreign key (org_id, user_id) references users (org_id, id) on delete cascade;

-- users
alter table users drop constraint if exists users_branch_id_fkey;
alter table users add constraint users_branch_id_fkey_tenant foreign key (org_id, branch_id) references branches (org_id, id);
alter table users drop constraint if exists users_role_fkey;
alter table users add constraint users_role_fkey_tenant foreign key (org_id, role) references roles (org_id, key);

-- ---------------------------------------------------------------------------------------------
-- 5. The application role: no ownership, no bypass, only the rows its organization owns.
-- ---------------------------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'pharma_app') then
    create role pharma_app nologin;
  end if;
end $$;
grant pharma_app to current_user;

grant usage on schema public to pharma_app;
grant select, insert, update, delete on all tables in schema public to pharma_app;
grant usage, select on all sequences in schema public to pharma_app;
alter default privileges in schema public grant select, insert, update, delete on tables to pharma_app;
alter default privileges in schema public grant usage, select on sequences to pharma_app;

-- ---------------------------------------------------------------------------------------------
-- 6. Row-Level Security on every tenant table, and on the organization list itself.
-- ---------------------------------------------------------------------------------------------

do $$
declare
  t text;
  tables text[] := array[

    'audit_log',
    'batches',
    'branch_counters',
    'branches',
    'cash_movements',
    'change_feed',
    'chat_attachments',
    'chat_conversations',
    'chat_members',
    'chat_message_receipts',
    'chat_messages',
    'chat_presence',
    'chat_reactions',
    'controlled_register',
    'customer_ledger',
    'customer_prescriptions',
    'customers',
    'devices',
    'integration_queue',
    'integration_runs',
    'invoice_sequences',
    'loyalty_settings',
    'points_ledger',
    'print_jobs',
    'product_prices',
    'products',
    'purchase_lines',
    'purchases',
    'return_lines',
    'returns',
    'role_permissions',
    'roles',
    'sale_line_batches',
    'sale_lines',
    'sale_payments',
    'sales',
    'sessions',
    'settings',
    'shifts',
    'stock_movements',
    'suppliers',
    'sync_conflicts',
    'sync_ops',
    'terminals',
    'transfer_lines',
    'transfers',
    'user_permissions',
    'users'
  ];
begin
  foreach t in array tables loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists tenant_isolation on %I', t);
    execute format(
      'create policy tenant_isolation on %I using (org_id = app_current_org()) with check (org_id = app_current_org())', t);
  end loop;
end $$;

alter table organizations enable row level security;
alter table organizations force row level security;
drop policy if exists tenant_self on organizations;
create policy tenant_self on organizations using (id = app_current_org()) with check (id = app_current_org());

-- login_attempts and schema_migrations stay outside the tenant model on purpose: one is the
-- sign-in throttle (it must see attempts that never reached an organization), the other is the
-- migration ledger. Neither carries shop content, and both are documented in docs/MULTI-TENANT.md.

-- ---------------------------------------------------------------------------------------------
-- 7. The two lookups that run before an organization is known.
--
-- Sign-in and session resolution happen before a request has an organization, so they cannot read
-- through RLS. They are the only two doors, they are SECURITY DEFINER, they return exactly the
-- columns the sign-in needs, and they are the only functions in the schema that may do this.
-- ---------------------------------------------------------------------------------------------

create or replace function app_login_users(p_email text)
returns table (
  o_user_id uuid, o_org_id uuid, o_password_hash text, o_active boolean,
  o_role text, o_name text, o_org_name text, o_org_slug text
)
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id, u.org_id, u.password_hash, u.active, u.role, u.name, o.name, o.slug
    from users u join organizations o on o.id = u.org_id
   where lower(u.email) = lower(p_email) and u.voided_at is null and o.status = 'active'
   order by u.created_at
$$;

create or replace function app_session(p_token_hash text)
returns table (
  o_user_id uuid, o_org_id uuid, o_email text, o_name text, o_role text, o_branch_id uuid,
  o_active boolean, o_impersonated_by uuid, o_user_perms json, o_role_perms text[],
  o_branch_code text, o_branch_name_ar text, o_branch_name_en text,
  o_role_name_ar text, o_role_name_en text, o_role_locked boolean,
  o_org_name text, o_org_slug text, o_platform_admin boolean
)
language sql stable security definer set search_path = public, pg_temp as $$
  select u.id, u.org_id, u.email, u.name, u.role, u.branch_id, u.active, s.impersonated_by,
         coalesce((select json_agg(json_build_object('perm', up.perm, 'allowed', up.allowed))
                     from user_permissions up where up.user_id = u.id and up.org_id = u.org_id), '[]'::json),
         coalesce((select array_agg(rp.perm)
                     from role_permissions rp where rp.role_key = u.role and rp.org_id = u.org_id), '{}'::text[]),
         b.code, b.name_ar, b.name_en, ro.name_ar, ro.name_en, coalesce(ro.locked, false),
         o.name, o.slug, u.platform_admin
    from sessions s
    join users u on u.id = s.user_id and u.org_id = s.org_id
    join organizations o on o.id = u.org_id
    left join branches b on b.id = u.branch_id and b.org_id = u.org_id
    left join roles ro on ro.key = u.role and ro.org_id = u.org_id
   where s.token_hash = p_token_hash and s.expires_at > now() and u.active and o.status = 'active'
$$;

revoke all on function app_login_users(text) from public;
revoke all on function app_session(text) from public;
-- Only the owner connection signs people in. The scoped role must not be able to read another
-- organization's password hashes through these, nor touch the migration ledger.
revoke all on function app_login_users(text) from pharma_app;
revoke all on function app_session(text) from pharma_app;
revoke all on table schema_migrations from pharma_app;

