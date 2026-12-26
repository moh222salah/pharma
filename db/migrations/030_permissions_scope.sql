-- His answers, in his words: a branch manager has his own branch's powers, and the stock figures
-- and the expiry lists are for the branch manager and the owner only.
--
-- A cashier sells: he does not read the shelf's quantities, where an item sits across branches, or
-- what is about to expire. A manager runs his branch, including its staff, but a role is a
-- shop-wide definition and the integrations screen is a shop-wide setting, so neither is his.

begin;

-- The till's role loses every stock figure it used to be able to open.
delete from role_permissions where role_key = 'cashier' and perm in ('stock.view', 'availability.view');

-- The branch manager gains his branch's staff, and loses the shop-wide integrations screen.
insert into role_permissions (role_key, perm)
values ('manager', 'users.view'), ('manager', 'users.manage')
on conflict do nothing;
delete from role_permissions where role_key = 'manager' and perm = 'integrations.view';

commit;
