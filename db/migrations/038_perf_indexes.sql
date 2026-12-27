-- Shift closing and the day's figures read payments by sale; history reads movements by product.
create index if not exists sale_payments_sale_idx on sale_payments (sale_id);
create index if not exists stock_movements_product_idx on stock_movements (product_id, branch_id, created_at desc);
