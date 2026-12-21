-- phase 0: discount is distributed to the lines so a refund can never exceed what was paid
alter table sale_lines add column if not exists discount_share numeric(12,2) not null default 0;
alter table sale_lines add column if not exists net_total numeric(12,2);
update sale_lines set net_total = line_total + tax_amount - discount_share where net_total is null;

alter table sales add column if not exists catalog_fetched_at timestamptz;
alter table sales add column if not exists price_exception boolean not null default false;
