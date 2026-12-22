-- a shelf a pharmacist can find things on: category for the till tabs, favourite for
-- the items this branch reaches for all day
alter table products add column if not exists category text;
alter table products add column if not exists favourite boolean not null default false;
create index if not exists products_category_idx on products(category) where category is not null;
