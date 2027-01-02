-- The shop's timezone, asked of the database in one place.
--
-- Every report, every "today", every shift boundary and every expiry count cuts its 24 hours at
-- midnight in the shop's own zone. That zone is the owner's setting, held under
-- `shop_profile.basics.timezone`, so the queries ask for it by name instead of each of them
-- naming Cairo. A shop that moves, or a branch abroad, changes one field and every figure
-- follows: the dates he reads on screen and the hours a report counts stay the same 24 hours.
--
-- Falls back to Cairo when the row has no value, so a fresh or half-filled database still counts
-- a day the way the shop does today.
create or replace function pharma_tz() returns text
  language sql stable
as $$
  select coalesce(
    (select nullif(value->'basics'->>'timezone', '') from settings where key = 'shop_profile'),
    'Africa/Cairo'
  )
$$;

-- An unreadable zone name would make every report fail, so a name the server does not know is
-- refused where it is written, in a sentence, rather than discovered later as an empty report.
drop function if exists pharma_tz_valid(text);

create or replace function pharma_tz_valid(tz text) returns boolean
  language sql stable
as $$
  -- The parameter is compared against the view's own `name` column by a qualified reference:
  -- an unqualified `name` here would resolve to the column and compare it with itself, which
  -- answers yes to every string.
  select exists (select 1 from pg_timezone_names z where z.name = tz)
$$;
