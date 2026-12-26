-- 034 · Public catalogue candidates and auditable dynamic pricing.
-- Market observations are not the legally approved retail price or supplier acquisition cost.
alter table products add column if not exists catalogue_status text not null default 'manual';
alter table products add column if not exists market_price_source text;
alter table products add column if not exists market_price_currency text not null default 'EGP';
do $$ begin
 if not exists (select 1 from pg_constraint where conname='products_catalogue_status_check') then
  alter table products add constraint products_catalogue_status_check
   check (catalogue_status in ('manual','candidate','verified','rejected'));
 end if;
end $$;
create index if not exists products_catalogue_status_idx on products(catalogue_status);
create table if not exists product_market_price_history (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references products(id) on delete cascade,
 source text not null,
 source_url text not null,
 observed_price numeric(12,2) not null check(observed_price > 0),
 currency text not null default 'EGP',
 observed_on date not null,
 imported_at timestamptz not null default now(),
 source_record jsonb not null default '{}'::jsonb,
 unique(product_id,source,source_url,observed_on,observed_price)
);
create index if not exists product_market_price_latest_idx
 on product_market_price_history(product_id,observed_on desc,imported_at desc);
create table if not exists branch_pricing_rules (
 branch_id uuid primary key references branches(id) on delete cascade,
 mode text not null default 'manual' check(mode in ('manual','cost_plus')),
 markup_percent numeric(7,3) not null default 0 check(markup_percent >= 0 and markup_percent <= 500),
 rounding_step numeric(10,2) not null default 0.50 check(rounding_step > 0),
 cap_at_market_reference boolean not null default false,
 auto_apply boolean not null default false check(auto_apply = false),
 updated_by uuid references users(id),
 updated_at timestamptz not null default now()
);
-- Existing product_prices remain the effective POS prices. No automatic price changes are enabled.
