-- A receipt is a document: the branch code it was issued under belongs to the sale, not to
-- whatever the branch is called today. Renumbering branches must not rewrite history.
alter table sales add column if not exists branch_code text;

update sales s
   set branch_code = coalesce(b.short_code, b.code)
  from branches b
 where b.id = s.branch_id and s.branch_code is null;
