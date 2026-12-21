-- pharma: initial schema
create extension if not exists pgcrypto;

create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  name_en text not null,
  address text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('owner','manager','cashier')),
  branch_id uuid references branches(id),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  user_agent text
);
create index if not exists sessions_user_idx on sessions(user_id);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  barcode text,
  name_ar text not null,
  name_en text not null,
  form text,
  unit text,
  tax_rate numeric(5,2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  min_stock integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists products_barcode_idx on products(barcode);

create table if not exists product_prices (
  product_id uuid not null references products(id) on delete cascade,
  branch_id uuid not null references branches(id) on delete cascade,
  price numeric(12,2) not null check (price >= 0),
  updated_at timestamptz not null default now(),
  primary key (product_id, branch_id)
);

create table if not exists batches (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  branch_id uuid not null references branches(id) on delete cascade,
  batch_no text not null,
  expiry_date date not null,
  qty_on_hand integer not null default 0,
  cost numeric(12,2),
  supplier text,
  received_at timestamptz not null default now(),
  unique (product_id, branch_id, batch_no, expiry_date)
);
create index if not exists batches_fefo_idx on batches(branch_id, product_id, expiry_date);

create table if not exists shifts (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  user_id uuid not null references users(id),
  status text not null default 'open' check (status in ('open','closed')),
  opening_cash numeric(12,2) not null default 0,
  counted_cash numeric(12,2),
  expected_cash numeric(12,2),
  variance numeric(12,2),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  notes text
);
create unique index if not exists shifts_one_open_per_user on shifts(user_id) where status = 'open';

create table if not exists sales (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  branch_id uuid not null references branches(id),
  cashier_id uuid references users(id),
  shift_id uuid references shifts(id),
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  tax_total numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  paid_total numeric(12,2) not null default 0,
  change_due numeric(12,2) not null default 0,
  currency text not null default 'EGP',
  status text not null default 'completed' check (status in ('completed','partially_refunded','refunded','void')),
  created_offline boolean not null default false,
  client_created_at timestamptz,
  created_at timestamptz not null default now(),
  synced_at timestamptz not null default now(),
  notes text
);
create index if not exists sales_branch_created_idx on sales(branch_id, created_at desc);
create index if not exists sales_shift_idx on sales(shift_id);

create table if not exists sale_lines (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references sales(id) on delete cascade,
  product_id uuid not null references products(id),
  batch_id uuid references batches(id),
  name_snapshot text not null,
  qty integer not null check (qty > 0),
  unit_price numeric(12,2) not null,
  tax_rate numeric(5,2) not null default 0,
  line_total numeric(12,2) not null,
  tax_amount numeric(12,2) not null default 0,
  refunded_qty integer not null default 0
);
create index if not exists sale_lines_sale_idx on sale_lines(sale_id);

create table if not exists sale_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references sales(id) on delete cascade,
  method text not null check (method in ('cash','card','wallet')),
  amount numeric(12,2) not null
);

create table if not exists returns (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  sale_id uuid not null references sales(id),
  branch_id uuid not null references branches(id),
  user_id uuid references users(id),
  total numeric(12,2) not null,
  reason text,
  created_offline boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists returns_sale_idx on returns(sale_id);

create table if not exists return_lines (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references returns(id) on delete cascade,
  sale_line_id uuid not null references sale_lines(id),
  product_id uuid not null references products(id),
  batch_id uuid references batches(id),
  qty integer not null check (qty > 0),
  unit_price numeric(12,2) not null,
  line_total numeric(12,2) not null
);

create table if not exists stock_movements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  product_id uuid not null references products(id),
  batch_id uuid references batches(id),
  qty integer not null,
  kind text not null check (kind in ('sale','return','receive','adjust','transfer_in','transfer_out')),
  ref_type text,
  ref_id text,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_branch_idx on stock_movements(branch_id, created_at desc);

create table if not exists sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,
  branch_id uuid references branches(id),
  kind text not null,
  detail jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_name text,
  role text,
  action text not null,
  entity text,
  entity_id text,
  summary text,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_log(created_at desc);

create table if not exists login_attempts (
  id uuid primary key default gen_random_uuid(),
  email text,
  ip text,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_idx on login_attempts(created_at desc);
