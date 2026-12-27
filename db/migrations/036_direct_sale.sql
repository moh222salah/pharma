-- A direct sale: the owner or an admin records a sale that belongs to no drawer. It is a real sale
-- (stock moves, the total is real, the payment method is recorded as chosen) but it is marked so a
-- shift's reconciliation and the Z-report never credit a drawer with money it never handled, and so
-- it can be reported on its own line.
alter table sales add column if not exists direct boolean not null default false;
alter table sales add column if not exists direct_by uuid references users(id);

create index if not exists sales_direct_idx on sales(branch_id, created_at desc) where direct;

-- Only the owner holds it. An admin who should have it is granted it through the permissions matrix,
-- which is why the permission is in the catalogue (pos · direct).
insert into role_permissions (role_key, perm)
select r.key, 'sales.direct' from roles r where r.key = 'owner'
on conflict do nothing;
