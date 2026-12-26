-- EDA-backed master catalogue metadata and non-stock branch targets.
alter table products add column if not exists registration_no text;
alter table products add column if not exists active_ingredient text;
alter table products add column if not exists manufacturer text;
alter table products add column if not exists strength text;
alter table products add column if not exists route text;
alter table products add column if not exists dosage_form text;
alter table products add column if not exists regulatory_status text;
alter table products add column if not exists gtin_verified boolean not null default false;
alter table products add column if not exists catalogue_source text;
alter table products add column if not exists catalogue_source_url text;
alter table products add column if not exists catalogue_updated_at timestamptz;
create index if not exists products_registration_no_idx on products(registration_no);
create index if not exists products_gtin_verified_idx on products(gtin_verified) where gtin_verified;
create table if not exists branch_product_stock_targets (
 product_id uuid not null references products(id) on delete cascade,
 branch_id uuid not null references branches(id) on delete cascade,
 target_qty integer not null default 100 check(target_qty >= 0),
 source text not null default 'catalogue-bootstrap',
 updated_at timestamptz not null default now(),
 primary key(product_id,branch_id)
);
create table if not exists catalogue_import_records (
 source text not null,
 external_id text not null,
 product_id uuid not null references products(id) on delete cascade,
 raw_record jsonb not null default '{}'::jsonb,
 imported_at timestamptz not null default now(),
 primary key(source,external_id)
);
create index if not exists catalogue_import_product_idx on catalogue_import_records(product_id);
