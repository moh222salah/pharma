-- A seasonal catalogue that is honest about where it came from.
-- Every row added from a public Egyptian pharmacy listing carries the page it was read on, the
-- market price that page showed, and the day it was seen. The selling price is NOT set: a market
-- price is not the shop's price, so product_prices stays empty and the till says so.
alter table products add column if not exists source_url text;
alter table products add column if not exists market_price numeric(12,2);
alter table products add column if not exists market_price_seen_on date;
alter table products add column if not exists seasonal_demo boolean not null default false;
create index if not exists products_seasonal_idx on products (seasonal_demo) where seasonal_demo;
