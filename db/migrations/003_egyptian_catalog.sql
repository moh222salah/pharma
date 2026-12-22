-- Egyptian market reference catalogue, separate from sellable inventory.
-- Source records are not EDA-verified and never create active POS products automatically.
alter table products add column if not exists generic_name text;
alter table products add column if not exists manufacturer text;
alter table products add column if not exists category text;
alter table products add column if not exists product_type text not null default 'human_pharmaceutical';
alter table products add column if not exists registration_no text;
alter table products add column if not exists regulatory_status text not null default 'unverified';
alter table products add column if not exists prescription_class text not null default 'unknown';
alter table products add column if not exists source_catalog_id integer;
create unique index if not exists products_source_catalog_uidx on products(source_catalog_id) where source_catalog_id is not null;
create index if not exists products_category_idx on products(category);
create index if not exists products_generic_name_idx on products(generic_name);

create table if not exists egyptian_catalog (
  source_id integer primary key,
  name_en text not null,
  name_ar text not null,
  active_ingredients text,
  manufacturer text,
  source_price text,
  barcode text,
  barcode_valid boolean not null default false,
  pack_units text,
  source_category text not null default 'uncategorized',
  source_slug text,
  source_commit text not null,
  source_data_as_of date not null default date '2026-11-02',
  regulatory_status text not null default 'unverified',
  imported_at timestamptz not null default now()
);
create index if not exists egyptian_catalog_category_idx on egyptian_catalog(source_category);
create index if not exists egyptian_catalog_barcode_idx on egyptian_catalog(barcode) where barcode is not null;
create index if not exists egyptian_catalog_name_en_idx on egyptian_catalog using btree (lower(name_en));
create index if not exists egyptian_catalog_name_ar_idx on egyptian_catalog(name_ar);
create index if not exists egyptian_catalog_ingredient_idx on egyptian_catalog using btree (lower(active_ingredients));
create index if not exists egyptian_catalog_manufacturer_idx on egyptian_catalog using btree (lower(manufacturer));

create table if not exists catalog_import_runs (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_commit text not null,
  imported_count integer not null,
  created_at timestamptz not null default now()
);
