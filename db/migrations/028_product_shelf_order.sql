-- A shelf order the owner can set himself.
-- The default till order was "whatever the Arabic name sorts to", which cannot put a fast-moving
-- medicine at the front. A product with a sort_order leads the grid, lowest number first; everything
-- else follows in Arabic name order. Null means "not placed", so nothing changes for the catalogue.
alter table products add column if not exists sort_order integer;
create index if not exists products_sort_order_idx on products (sort_order) where sort_order is not null;
