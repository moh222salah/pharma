-- 045_multi_tenant.down.sql — puts the schema back exactly as 045 found it.
--
-- Every step here is the inverse of a step in 045_multi_tenant.sql: the policies go, the composite
-- foreign keys are replaced by the single-column ones they replaced, the per-organization keys are
-- dropped, the org_id columns are removed, the two sign-in functions and the application role are
-- dropped, and the organizations table goes with them. No shop row is touched.

-- Run in one transaction:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f db/rollback/045_multi_tenant.down.sql
-- Deploy the previous code with it: this code cannot run without the organization columns.

-- Once a second organization exists, removing org_id would pour its rows into the first shop.
do $$
begin
  if (select count(*) from organizations) > 1 then
    raise exception 'rollback refused: more than one organization exists';
  end if;
end $$;

-- 6. Row-Level Security

drop policy if exists tenant_isolation on audit_log;
alter table audit_log no force row level security;
alter table audit_log disable row level security;
drop policy if exists tenant_isolation on batches;
alter table batches no force row level security;
alter table batches disable row level security;
drop policy if exists tenant_isolation on branch_counters;
alter table branch_counters no force row level security;
alter table branch_counters disable row level security;
drop policy if exists tenant_isolation on branches;
alter table branches no force row level security;
alter table branches disable row level security;
drop policy if exists tenant_isolation on cash_movements;
alter table cash_movements no force row level security;
alter table cash_movements disable row level security;
drop policy if exists tenant_isolation on change_feed;
alter table change_feed no force row level security;
alter table change_feed disable row level security;
drop policy if exists tenant_isolation on chat_attachments;
alter table chat_attachments no force row level security;
alter table chat_attachments disable row level security;
drop policy if exists tenant_isolation on chat_conversations;
alter table chat_conversations no force row level security;
alter table chat_conversations disable row level security;
drop policy if exists tenant_isolation on chat_members;
alter table chat_members no force row level security;
alter table chat_members disable row level security;
drop policy if exists tenant_isolation on chat_message_receipts;
alter table chat_message_receipts no force row level security;
alter table chat_message_receipts disable row level security;
drop policy if exists tenant_isolation on chat_messages;
alter table chat_messages no force row level security;
alter table chat_messages disable row level security;
drop policy if exists tenant_isolation on chat_presence;
alter table chat_presence no force row level security;
alter table chat_presence disable row level security;
drop policy if exists tenant_isolation on chat_reactions;
alter table chat_reactions no force row level security;
alter table chat_reactions disable row level security;
drop policy if exists tenant_isolation on controlled_register;
alter table controlled_register no force row level security;
alter table controlled_register disable row level security;
drop policy if exists tenant_isolation on customer_ledger;
alter table customer_ledger no force row level security;
alter table customer_ledger disable row level security;
drop policy if exists tenant_isolation on customer_prescriptions;
alter table customer_prescriptions no force row level security;
alter table customer_prescriptions disable row level security;
drop policy if exists tenant_isolation on customers;
alter table customers no force row level security;
alter table customers disable row level security;
drop policy if exists tenant_isolation on devices;
alter table devices no force row level security;
alter table devices disable row level security;
drop policy if exists tenant_isolation on integration_queue;
alter table integration_queue no force row level security;
alter table integration_queue disable row level security;
drop policy if exists tenant_isolation on integration_runs;
alter table integration_runs no force row level security;
alter table integration_runs disable row level security;
drop policy if exists tenant_isolation on invoice_sequences;
alter table invoice_sequences no force row level security;
alter table invoice_sequences disable row level security;
drop policy if exists tenant_isolation on loyalty_settings;
alter table loyalty_settings no force row level security;
alter table loyalty_settings disable row level security;
drop policy if exists tenant_isolation on points_ledger;
alter table points_ledger no force row level security;
alter table points_ledger disable row level security;
drop policy if exists tenant_isolation on print_jobs;
alter table print_jobs no force row level security;
alter table print_jobs disable row level security;
drop policy if exists tenant_isolation on product_prices;
alter table product_prices no force row level security;
alter table product_prices disable row level security;
drop policy if exists tenant_isolation on products;
alter table products no force row level security;
alter table products disable row level security;
drop policy if exists tenant_isolation on purchase_lines;
alter table purchase_lines no force row level security;
alter table purchase_lines disable row level security;
drop policy if exists tenant_isolation on purchases;
alter table purchases no force row level security;
alter table purchases disable row level security;
drop policy if exists tenant_isolation on return_lines;
alter table return_lines no force row level security;
alter table return_lines disable row level security;
drop policy if exists tenant_isolation on returns;
alter table returns no force row level security;
alter table returns disable row level security;
drop policy if exists tenant_isolation on role_permissions;
alter table role_permissions no force row level security;
alter table role_permissions disable row level security;
drop policy if exists tenant_isolation on roles;
alter table roles no force row level security;
alter table roles disable row level security;
drop policy if exists tenant_isolation on sale_line_batches;
alter table sale_line_batches no force row level security;
alter table sale_line_batches disable row level security;
drop policy if exists tenant_isolation on sale_lines;
alter table sale_lines no force row level security;
alter table sale_lines disable row level security;
drop policy if exists tenant_isolation on sale_payments;
alter table sale_payments no force row level security;
alter table sale_payments disable row level security;
drop policy if exists tenant_isolation on sales;
alter table sales no force row level security;
alter table sales disable row level security;
drop policy if exists tenant_isolation on sessions;
alter table sessions no force row level security;
alter table sessions disable row level security;
drop policy if exists tenant_isolation on settings;
alter table settings no force row level security;
alter table settings disable row level security;
drop policy if exists tenant_isolation on shifts;
alter table shifts no force row level security;
alter table shifts disable row level security;
drop policy if exists tenant_isolation on stock_movements;
alter table stock_movements no force row level security;
alter table stock_movements disable row level security;
drop policy if exists tenant_isolation on suppliers;
alter table suppliers no force row level security;
alter table suppliers disable row level security;
drop policy if exists tenant_isolation on sync_conflicts;
alter table sync_conflicts no force row level security;
alter table sync_conflicts disable row level security;
drop policy if exists tenant_isolation on sync_ops;
alter table sync_ops no force row level security;
alter table sync_ops disable row level security;
drop policy if exists tenant_isolation on terminals;
alter table terminals no force row level security;
alter table terminals disable row level security;
drop policy if exists tenant_isolation on transfer_lines;
alter table transfer_lines no force row level security;
alter table transfer_lines disable row level security;
drop policy if exists tenant_isolation on transfers;
alter table transfers no force row level security;
alter table transfers disable row level security;
drop policy if exists tenant_isolation on user_permissions;
alter table user_permissions no force row level security;
alter table user_permissions disable row level security;
drop policy if exists tenant_isolation on users;
alter table users no force row level security;
alter table users disable row level security;

drop policy if exists tenant_self on organizations;
alter table organizations no force row level security;
alter table organizations disable row level security;

-- 4. Referential containment


-- batches
alter table batches drop constraint if exists batches_branch_id_fkey_tenant;
alter table batches add constraint batches_branch_id_fkey foreign key (branch_id) references branches (id) on delete cascade;
alter table batches drop constraint if exists batches_product_id_fkey_tenant;
alter table batches add constraint batches_product_id_fkey foreign key (product_id) references products (id) on delete cascade;

-- branch_counters
alter table branch_counters drop constraint if exists branch_counters_branch_id_fkey_tenant;
alter table branch_counters add constraint branch_counters_branch_id_fkey foreign key (branch_id) references branches (id) on delete cascade;

-- cash_movements
alter table cash_movements drop constraint if exists cash_movements_branch_id_fkey_tenant;
alter table cash_movements add constraint cash_movements_branch_id_fkey foreign key (branch_id) references branches (id);
alter table cash_movements drop constraint if exists cash_movements_created_by_fkey_tenant;
alter table cash_movements add constraint cash_movements_created_by_fkey foreign key (created_by) references users (id);
alter table cash_movements drop constraint if exists cash_movements_shift_id_fkey_tenant;
alter table cash_movements add constraint cash_movements_shift_id_fkey foreign key (shift_id) references shifts (id);

-- chat_attachments
alter table chat_attachments drop constraint if exists chat_attachments_message_id_fkey_tenant;
alter table chat_attachments add constraint chat_attachments_message_id_fkey foreign key (message_id) references chat_messages (id) on delete cascade;

-- chat_conversations
alter table chat_conversations drop constraint if exists chat_conversations_created_by_fkey_tenant;
alter table chat_conversations add constraint chat_conversations_created_by_fkey foreign key (created_by) references users (id);

-- chat_members
alter table chat_members drop constraint if exists chat_members_conversation_id_fkey_tenant;
alter table chat_members add constraint chat_members_conversation_id_fkey foreign key (conversation_id) references chat_conversations (id) on delete cascade;
alter table chat_members drop constraint if exists chat_members_user_id_fkey_tenant;
alter table chat_members add constraint chat_members_user_id_fkey foreign key (user_id) references users (id) on delete cascade;

-- chat_message_receipts
alter table chat_message_receipts drop constraint if exists chat_message_receipts_message_id_fkey_tenant;
alter table chat_message_receipts add constraint chat_message_receipts_message_id_fkey foreign key (message_id) references chat_messages (id) on delete cascade;
alter table chat_message_receipts drop constraint if exists chat_message_receipts_user_id_fkey_tenant;
alter table chat_message_receipts add constraint chat_message_receipts_user_id_fkey foreign key (user_id) references users (id) on delete cascade;

-- chat_messages
alter table chat_messages drop constraint if exists chat_messages_conversation_id_fkey_tenant;
alter table chat_messages add constraint chat_messages_conversation_id_fkey foreign key (conversation_id) references chat_conversations (id) on delete cascade;
alter table chat_messages drop constraint if exists chat_messages_product_id_fkey_tenant;
alter table chat_messages add constraint chat_messages_product_id_fkey foreign key (product_id) references products (id) on delete set null;
alter table chat_messages drop constraint if exists chat_messages_reply_to_id_fkey_tenant;
alter table chat_messages add constraint chat_messages_reply_to_id_fkey foreign key (reply_to_id) references chat_messages (id) on delete set null;
alter table chat_messages drop constraint if exists chat_messages_sender_id_fkey_tenant;
alter table chat_messages add constraint chat_messages_sender_id_fkey foreign key (sender_id) references users (id);

-- chat_presence
alter table chat_presence drop constraint if exists chat_presence_conversation_id_fkey_tenant;
alter table chat_presence add constraint chat_presence_conversation_id_fkey foreign key (conversation_id) references chat_conversations (id) on delete cascade;
alter table chat_presence drop constraint if exists chat_presence_user_id_fkey_tenant;
alter table chat_presence add constraint chat_presence_user_id_fkey foreign key (user_id) references users (id) on delete cascade;

-- chat_reactions
alter table chat_reactions drop constraint if exists chat_reactions_message_id_fkey_tenant;
alter table chat_reactions add constraint chat_reactions_message_id_fkey foreign key (message_id) references chat_messages (id) on delete cascade;
alter table chat_reactions drop constraint if exists chat_reactions_user_id_fkey_tenant;
alter table chat_reactions add constraint chat_reactions_user_id_fkey foreign key (user_id) references users (id) on delete cascade;

-- controlled_register
alter table controlled_register drop constraint if exists controlled_register_batch_id_fkey_tenant;
alter table controlled_register add constraint controlled_register_batch_id_fkey foreign key (batch_id) references batches (id);
alter table controlled_register drop constraint if exists controlled_register_branch_id_fkey_tenant;
alter table controlled_register add constraint controlled_register_branch_id_fkey foreign key (branch_id) references branches (id);
alter table controlled_register drop constraint if exists controlled_register_dispensed_by_fkey_tenant;
alter table controlled_register add constraint controlled_register_dispensed_by_fkey foreign key (dispensed_by) references users (id);
alter table controlled_register drop constraint if exists controlled_register_product_id_fkey_tenant;
alter table controlled_register add constraint controlled_register_product_id_fkey foreign key (product_id) references products (id);
alter table controlled_register drop constraint if exists controlled_register_sale_id_fkey_tenant;
alter table controlled_register add constraint controlled_register_sale_id_fkey foreign key (sale_id) references sales (id);
alter table controlled_register drop constraint if exists controlled_register_sale_line_id_fkey_tenant;
alter table controlled_register add constraint controlled_register_sale_line_id_fkey foreign key (sale_line_id) references sale_lines (id);

-- customer_ledger
alter table customer_ledger drop constraint if exists customer_ledger_created_by_fkey_tenant;
alter table customer_ledger add constraint customer_ledger_created_by_fkey foreign key (created_by) references users (id);
alter table customer_ledger drop constraint if exists customer_ledger_customer_id_fkey_tenant;
alter table customer_ledger add constraint customer_ledger_customer_id_fkey foreign key (customer_id) references customers (id) on delete cascade;
alter table customer_ledger drop constraint if exists customer_ledger_sale_id_fkey_tenant;
alter table customer_ledger add constraint customer_ledger_sale_id_fkey foreign key (sale_id) references sales (id);

-- customer_prescriptions
alter table customer_prescriptions drop constraint if exists customer_prescriptions_customer_id_fkey_tenant;
alter table customer_prescriptions add constraint customer_prescriptions_customer_id_fkey foreign key (customer_id) references customers (id) on delete cascade;

-- customers
alter table customers drop constraint if exists customers_merged_into_fkey_tenant;
alter table customers add constraint customers_merged_into_fkey foreign key (merged_into) references customers (id);

-- devices
alter table devices drop constraint if exists devices_branch_id_fkey_tenant;
alter table devices add constraint devices_branch_id_fkey foreign key (branch_id) references branches (id);

-- invoice_sequences
alter table invoice_sequences drop constraint if exists invoice_sequences_branch_id_fkey_tenant;
alter table invoice_sequences add constraint invoice_sequences_branch_id_fkey foreign key (branch_id) references branches (id) on delete cascade;

-- points_ledger
alter table points_ledger drop constraint if exists points_ledger_customer_id_fkey_tenant;
alter table points_ledger add constraint points_ledger_customer_id_fkey foreign key (customer_id) references customers (id) on delete cascade;

-- print_jobs
alter table print_jobs drop constraint if exists print_jobs_branch_id_fkey_tenant;
alter table print_jobs add constraint print_jobs_branch_id_fkey foreign key (branch_id) references branches (id);
alter table print_jobs drop constraint if exists print_jobs_created_by_fkey_tenant;
alter table print_jobs add constraint print_jobs_created_by_fkey foreign key (created_by) references users (id);
alter table print_jobs drop constraint if exists print_jobs_printed_by_fkey_tenant;
alter table print_jobs add constraint print_jobs_printed_by_fkey foreign key (printed_by) references users (id);

-- product_prices
alter table product_prices drop constraint if exists product_prices_branch_id_fkey_tenant;
alter table product_prices add constraint product_prices_branch_id_fkey foreign key (branch_id) references branches (id) on delete cascade;
alter table product_prices drop constraint if exists product_prices_product_id_fkey_tenant;
alter table product_prices add constraint product_prices_product_id_fkey foreign key (product_id) references products (id) on delete cascade;

-- purchase_lines
alter table purchase_lines drop constraint if exists purchase_lines_product_id_fkey_tenant;
alter table purchase_lines add constraint purchase_lines_product_id_fkey foreign key (product_id) references products (id);
alter table purchase_lines drop constraint if exists purchase_lines_purchase_id_fkey_tenant;
alter table purchase_lines add constraint purchase_lines_purchase_id_fkey foreign key (purchase_id) references purchases (id) on delete cascade;

-- purchases
alter table purchases drop constraint if exists purchases_branch_id_fkey_tenant;
alter table purchases add constraint purchases_branch_id_fkey foreign key (branch_id) references branches (id);
alter table purchases drop constraint if exists purchases_created_by_fkey_tenant;
alter table purchases add constraint purchases_created_by_fkey foreign key (created_by) references users (id);
alter table purchases drop constraint if exists purchases_supplier_id_fkey_tenant;
alter table purchases add constraint purchases_supplier_id_fkey foreign key (supplier_id) references suppliers (id);

-- return_lines
alter table return_lines drop constraint if exists return_lines_batch_id_fkey_tenant;
alter table return_lines add constraint return_lines_batch_id_fkey foreign key (batch_id) references batches (id);
alter table return_lines drop constraint if exists return_lines_product_id_fkey_tenant;
alter table return_lines add constraint return_lines_product_id_fkey foreign key (product_id) references products (id);
alter table return_lines drop constraint if exists return_lines_return_id_fkey_tenant;
alter table return_lines add constraint return_lines_return_id_fkey foreign key (return_id) references returns (id) on delete cascade;
alter table return_lines drop constraint if exists return_lines_sale_line_id_fkey_tenant;
alter table return_lines add constraint return_lines_sale_line_id_fkey foreign key (sale_line_id) references sale_lines (id);

-- returns
alter table returns drop constraint if exists returns_branch_id_fkey_tenant;
alter table returns add constraint returns_branch_id_fkey foreign key (branch_id) references branches (id);
alter table returns drop constraint if exists returns_sale_id_fkey_tenant;
alter table returns add constraint returns_sale_id_fkey foreign key (sale_id) references sales (id);
alter table returns drop constraint if exists returns_user_id_fkey_tenant;
alter table returns add constraint returns_user_id_fkey foreign key (user_id) references users (id);

-- sale_line_batches
alter table sale_line_batches drop constraint if exists sale_line_batches_batch_id_fkey_tenant;
alter table sale_line_batches add constraint sale_line_batches_batch_id_fkey foreign key (batch_id) references batches (id);
alter table sale_line_batches drop constraint if exists sale_line_batches_sale_line_id_fkey_tenant;
alter table sale_line_batches add constraint sale_line_batches_sale_line_id_fkey foreign key (sale_line_id) references sale_lines (id) on delete cascade;

-- sale_lines
alter table sale_lines drop constraint if exists sale_lines_batch_id_fkey_tenant;
alter table sale_lines add constraint sale_lines_batch_id_fkey foreign key (batch_id) references batches (id);
alter table sale_lines drop constraint if exists sale_lines_product_id_fkey_tenant;
alter table sale_lines add constraint sale_lines_product_id_fkey foreign key (product_id) references products (id);
alter table sale_lines drop constraint if exists sale_lines_sale_id_fkey_tenant;
alter table sale_lines add constraint sale_lines_sale_id_fkey foreign key (sale_id) references sales (id) on delete cascade;

-- sale_payments
alter table sale_payments drop constraint if exists sale_payments_sale_id_fkey_tenant;
alter table sale_payments add constraint sale_payments_sale_id_fkey foreign key (sale_id) references sales (id) on delete cascade;

-- sales
alter table sales drop constraint if exists sales_branch_id_fkey_tenant;
alter table sales add constraint sales_branch_id_fkey foreign key (branch_id) references branches (id);
alter table sales drop constraint if exists sales_cashier_id_fkey_tenant;
alter table sales add constraint sales_cashier_id_fkey foreign key (cashier_id) references users (id);
alter table sales drop constraint if exists sales_customer_id_fkey_tenant;
alter table sales add constraint sales_customer_id_fkey foreign key (customer_id) references customers (id);
alter table sales drop constraint if exists sales_direct_by_fkey_tenant;
alter table sales add constraint sales_direct_by_fkey foreign key (direct_by) references users (id);
alter table sales drop constraint if exists sales_shift_id_fkey_tenant;
alter table sales add constraint sales_shift_id_fkey foreign key (shift_id) references shifts (id);

-- sessions
alter table sessions drop constraint if exists sessions_impersonated_by_fkey_tenant;
alter table sessions add constraint sessions_impersonated_by_fkey foreign key (impersonated_by) references users (id);
alter table sessions drop constraint if exists sessions_user_id_fkey_tenant;
alter table sessions add constraint sessions_user_id_fkey foreign key (user_id) references users (id) on delete cascade;

-- shifts
alter table shifts drop constraint if exists shifts_branch_id_fkey_tenant;
alter table shifts add constraint shifts_branch_id_fkey foreign key (branch_id) references branches (id);
alter table shifts drop constraint if exists shifts_user_id_fkey_tenant;
alter table shifts add constraint shifts_user_id_fkey foreign key (user_id) references users (id);

-- stock_movements
alter table stock_movements drop constraint if exists stock_movements_batch_id_fkey_tenant;
alter table stock_movements add constraint stock_movements_batch_id_fkey foreign key (batch_id) references batches (id);
alter table stock_movements drop constraint if exists stock_movements_branch_id_fkey_tenant;
alter table stock_movements add constraint stock_movements_branch_id_fkey foreign key (branch_id) references branches (id);
alter table stock_movements drop constraint if exists stock_movements_created_by_fkey_tenant;
alter table stock_movements add constraint stock_movements_created_by_fkey foreign key (created_by) references users (id);
alter table stock_movements drop constraint if exists stock_movements_product_id_fkey_tenant;
alter table stock_movements add constraint stock_movements_product_id_fkey foreign key (product_id) references products (id);

-- sync_conflicts
alter table sync_conflicts drop constraint if exists sync_conflicts_branch_id_fkey_tenant;
alter table sync_conflicts add constraint sync_conflicts_branch_id_fkey foreign key (branch_id) references branches (id);
alter table sync_conflicts drop constraint if exists sync_conflicts_resolved_by_fkey_tenant;
alter table sync_conflicts add constraint sync_conflicts_resolved_by_fkey foreign key (resolved_by) references users (id);

-- terminals
alter table terminals drop constraint if exists terminals_branch_id_fkey_tenant;
alter table terminals add constraint terminals_branch_id_fkey foreign key (branch_id) references branches (id) on delete cascade;

-- transfer_lines
alter table transfer_lines drop constraint if exists transfer_lines_product_id_fkey_tenant;
alter table transfer_lines add constraint transfer_lines_product_id_fkey foreign key (product_id) references products (id);
alter table transfer_lines drop constraint if exists transfer_lines_transfer_id_fkey_tenant;
alter table transfer_lines add constraint transfer_lines_transfer_id_fkey foreign key (transfer_id) references transfers (id) on delete cascade;

-- transfers
alter table transfers drop constraint if exists transfers_from_branch_fkey_tenant;
alter table transfers add constraint transfers_from_branch_fkey foreign key (from_branch) references branches (id);
alter table transfers drop constraint if exists transfers_received_by_fkey_tenant;
alter table transfers add constraint transfers_received_by_fkey foreign key (received_by) references users (id);
alter table transfers drop constraint if exists transfers_sent_by_fkey_tenant;
alter table transfers add constraint transfers_sent_by_fkey foreign key (sent_by) references users (id);
alter table transfers drop constraint if exists transfers_to_branch_fkey_tenant;
alter table transfers add constraint transfers_to_branch_fkey foreign key (to_branch) references branches (id);

-- user_permissions
alter table user_permissions drop constraint if exists user_permissions_user_id_fkey_tenant;
alter table user_permissions add constraint user_permissions_user_id_fkey foreign key (user_id) references users (id) on delete cascade;

-- users
alter table users drop constraint if exists users_branch_id_fkey_tenant;
alter table users add constraint users_branch_id_fkey foreign key (branch_id) references branches (id);
alter table users drop constraint if exists users_role_fkey_tenant;

-- 4. the parent keys added for those foreign keys

alter table batches drop constraint if exists batches_org_id_key;
alter table branches drop constraint if exists branches_org_id_key;
alter table chat_conversations drop constraint if exists chat_conversations_org_id_key;
alter table chat_messages drop constraint if exists chat_messages_org_id_key;
alter table customers drop constraint if exists customers_org_id_key;
alter table products drop constraint if exists products_org_id_key;
alter table purchases drop constraint if exists purchases_org_id_key;
alter table returns drop constraint if exists returns_org_id_key;
alter table sale_lines drop constraint if exists sale_lines_org_id_key;
alter table sales drop constraint if exists sales_org_id_key;
alter table shifts drop constraint if exists shifts_org_id_key;
alter table suppliers drop constraint if exists suppliers_org_id_key;
alter table transfers drop constraint if exists transfers_org_id_key;
alter table users drop constraint if exists users_org_id_key;

-- 3. Identity back to global
alter table role_permissions drop constraint if exists role_permissions_role_key_fkey;
alter table role_permissions drop constraint if exists role_permissions_pkey;
alter table roles drop constraint if exists roles_pkey;
alter table roles add constraint roles_pkey primary key (key);
alter table role_permissions add constraint role_permissions_pkey primary key (role_key, perm);
alter table role_permissions add constraint role_permissions_role_key_fkey
  foreign key (role_key) references roles (key) on delete cascade;
alter table users add constraint users_role_fkey foreign key (role) references roles (key);

alter table settings drop constraint if exists settings_pkey;
alter table settings add constraint settings_pkey primary key (key);
alter table loyalty_settings drop constraint if exists loyalty_settings_pkey;
alter table loyalty_settings add constraint loyalty_settings_pkey primary key (organization);

drop index if exists users_org_email_key;
alter table users add constraint users_email_key unique (email);
drop index if exists products_org_sku_key;
alter table products add constraint products_sku_key unique (sku);
drop index if exists branches_org_code_key;
alter table branches add constraint branches_code_key unique (code);
drop index if exists branches_org_short_code_key;
create unique index branches_short_code_key on branches (short_code) where short_code is not null;
drop index if exists settings_org_key_key;
drop index if exists purchases_org_number_key;
alter table purchases add constraint purchases_number_key unique (number);
drop index if exists transfers_org_number_key;
alter table transfers add constraint transfers_number_key unique (number);
drop index if exists chat_conversations_org_direct_key;
alter table chat_conversations add constraint chat_conversations_direct_key_key unique (direct_key);
drop index if exists terminals_org_device_key;
alter table terminals add constraint terminals_device_key_key unique (device_key);
drop index if exists integration_queue_org_ref_key;
alter table integration_queue add constraint integration_queue_channel_ref_type_ref_id_key unique (channel, ref_type, ref_id);
drop index if exists points_ledger_org_idempotency_key;
alter table points_ledger add constraint points_ledger_idempotency_key_key unique (idempotency_key);
drop index if exists cash_movements_org_client_id_key;
alter table cash_movements add constraint cash_movements_client_id_key unique (client_id);
drop index if exists returns_org_client_id_key;
alter table returns add constraint returns_client_id_key unique (client_id);
drop index if exists sales_org_client_id_key;
alter table sales add constraint sales_client_id_key unique (client_id);
drop index if exists customers_org_phone_key;
create unique index customers_phone_key on customers (phone) where phone is not null;
drop index if exists customers_org_phone_norm_idx;
create unique index customers_org_phone_idx on customers (organization, phone_norm)
  where phone_norm is not null and merged_into is null;

-- 2. Ownership columns

alter table audit_log drop column if exists org_id;
alter table batches drop column if exists org_id;
alter table branch_counters drop column if exists org_id;
alter table branches drop column if exists org_id;
alter table cash_movements drop column if exists org_id;
alter table change_feed drop column if exists org_id;
alter table chat_attachments drop column if exists org_id;
alter table chat_conversations drop column if exists org_id;
alter table chat_members drop column if exists org_id;
alter table chat_message_receipts drop column if exists org_id;
alter table chat_messages drop column if exists org_id;
alter table chat_presence drop column if exists org_id;
alter table chat_reactions drop column if exists org_id;
alter table controlled_register drop column if exists org_id;
alter table customer_ledger drop column if exists org_id;
alter table customer_prescriptions drop column if exists org_id;
alter table customers drop column if exists org_id;
alter table devices drop column if exists org_id;
alter table integration_queue drop column if exists org_id;
alter table integration_runs drop column if exists org_id;
alter table invoice_sequences drop column if exists org_id;
alter table loyalty_settings drop column if exists org_id;
alter table points_ledger drop column if exists org_id;
alter table print_jobs drop column if exists org_id;
alter table product_prices drop column if exists org_id;
alter table products drop column if exists org_id;
alter table purchase_lines drop column if exists org_id;
alter table purchases drop column if exists org_id;
alter table return_lines drop column if exists org_id;
alter table returns drop column if exists org_id;
alter table role_permissions drop column if exists org_id;
alter table roles drop column if exists org_id;
alter table sale_line_batches drop column if exists org_id;
alter table sale_lines drop column if exists org_id;
alter table sale_payments drop column if exists org_id;
alter table sales drop column if exists org_id;
alter table sessions drop column if exists org_id;
alter table settings drop column if exists org_id;
alter table shifts drop column if exists org_id;
alter table stock_movements drop column if exists org_id;
alter table suppliers drop column if exists org_id;
alter table sync_conflicts drop column if exists org_id;
alter table sync_ops drop column if exists org_id;
alter table terminals drop column if exists org_id;
alter table transfer_lines drop column if exists org_id;
alter table transfers drop column if exists org_id;
alter table user_permissions drop column if exists org_id;
alter table users drop column if exists org_id;

-- 1. the organization list
alter table users drop column if exists platform_admin;
drop table if exists organizations;

-- 7. the two sign-in doors
drop function if exists app_session(text);
drop function if exists app_login_users(text);
drop function if exists app_current_org();
drop function if exists app_current_user();

-- 5. the application role
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pharma_app') then
    execute 'revoke all on all tables in schema public from pharma_app';
    execute 'revoke all on all sequences in schema public from pharma_app';
    execute 'revoke all on schema public from pharma_app';
    execute 'drop owned by pharma_app';
    execute 'drop role pharma_app';
  end if;
end $$;

delete from schema_migrations where name in ('044_multi_tenant.sql', '045_multi_tenant.sql');

