-- Every branch gets a short code in the B<n> form, stored once, so the header can name the till
-- compactly («Pharma B1»). A code already in that form is kept; the rest are numbered by creation
-- order into the free numbers, so no two branches can share one.
alter table branches add column if not exists short_code text;

do $$
declare r record; n int := 0; cand text;
begin
  update branches set short_code = code where short_code is null and code ~ '^B[0-9]+$';
  for r in select id from branches where short_code is null and not is_test order by created_at loop
    loop
      n := n + 1;
      cand := 'B' || n;
      exit when not exists (select 1 from branches where short_code = cand);
    end loop;
    update branches set short_code = cand where id = r.id;
  end loop;
end $$;

create unique index if not exists branches_short_code_key on branches (short_code) where short_code is not null;
