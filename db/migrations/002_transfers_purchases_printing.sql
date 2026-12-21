-- transfers between branches, supplier purchases, print queue, device identity

alter table sales add column if not exists device_id text;
alter table stock_movements add column if not exists device_id text;
alter table audit_log add column if not exists device_id text;

create table if not exists terminals (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id) on delete cascade,
  label text not null,
  device_key text not null unique,
  enrolled_at timestamptz not null default now(),
  last_seen timestamptz
);

create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  supplier_id uuid references suppliers(id),
  number text not null unique,
  invoice_no text,
  status text not null default 'draft' check (status in ('draft','ordered','partial','received','cancelled')),
  notes text,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  received_at timestamptz
);

create table if not exists purchase_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references purchases(id) on delete cascade,
  product_id uuid not null references products(id),
  qty_ordered integer not null check (qty_ordered > 0),
  qty_received integer not null default 0,
  cost numeric(12,2),
  batch_no text,
  expiry_date date
);
create index if not exists purchase_lines_purchase_idx on purchase_lines(purchase_id);

create table if not exists transfers (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  from_branch uuid not null references branches(id),
  to_branch uuid not null references branches(id),
  status text not null default 'sent' check (status in ('draft','sent','received','cancelled')),
  notes text,
  sent_by uuid references users(id),
  sent_at timestamptz not null default now(),
  received_by uuid references users(id),
  received_at timestamptz,
  discrepancy text
);
create index if not exists transfers_to_idx on transfers(to_branch, status);

create table if not exists transfer_lines (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references transfers(id) on delete cascade,
  product_id uuid not null references products(id),
  batch_no text not null,
  expiry_date date not null,
  qty integer not null check (qty > 0),
  received_qty integer
);

create table if not exists print_jobs (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  terminal_id text,
  kind text not null check (kind in ('receipt','reprint','shift_close','label')),
  ref_type text,
  ref_id text,
  payload text not null,            -- base64 ESC/POS bytes (rasterised receipt)
  width_dots integer not null default 576,
  status text not null default 'queued' check (status in ('queued','printed','failed')),
  attempts integer not null default 0,
  reason text,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  printed_by uuid references users(id),
  printed_at timestamptz,
  error text
);
create index if not exists print_jobs_branch_idx on print_jobs(branch_id, status, created_at);
