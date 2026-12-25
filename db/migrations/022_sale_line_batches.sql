-- A sale line may be covered by more than one batch. Each allocation is its own row, so a return
-- goes back to the batch it came from and the profit per line is real.
create table if not exists sale_line_batches (
  id uuid primary key default gen_random_uuid(),
  sale_line_id uuid not null references sale_lines(id) on delete cascade,
  batch_id uuid not null references batches(id),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12,2),
  created_at timestamptz not null default now(),
  unique (sale_line_id, batch_id)
);
create index if not exists sale_line_batches_line_idx on sale_line_batches (sale_line_id);
