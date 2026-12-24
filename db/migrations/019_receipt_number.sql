-- A receipt number a pharmacist can read off the paper and match in the system: short, sequential
-- per branch, gapless, assigned at commit inside the same transaction that writes the sale.
create table if not exists branch_counters (
  branch_id uuid primary key references branches(id) on delete cascade,
  receipt_seq bigint not null default 0
);

alter table sales add column if not exists receipt_no text;

with numbered as (
  select id, branch_id, row_number() over (partition by branch_id order by created_at, id) as rn
    from sales
   where receipt_no is null
)
update sales s
   set receipt_no = 'MOH-' || lpad(n.rn::text, 6, '0')
  from numbered n
 where s.id = n.id;

insert into branch_counters (branch_id, receipt_seq)
select branch_id, max(rn)
  from (select branch_id, row_number() over (partition by branch_id order by created_at, id) as rn from sales) t
 group by branch_id
on conflict (branch_id) do update set receipt_seq = greatest(branch_counters.receipt_seq, excluded.receipt_seq);

create unique index if not exists sales_receipt_no_branch_idx on sales (branch_id, receipt_no);
