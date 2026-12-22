-- A branch that exists so tests can run against the real system without landing in the shop's
-- own numbers. Test traffic is kept, never deleted, and left out of the business views.
alter table branches add column if not exists is_test boolean not null default false;
update branches set is_test = true where code = 'QA';
