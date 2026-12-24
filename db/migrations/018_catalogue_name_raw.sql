-- The catalogue names are imported from a supplier price log and carry scrape artifacts
-- (".mg", ".60mg", "cov-ersyl", "&amp;"). The display name is repaired in place, and the exact
-- string that was imported is kept here so nothing is lost and a better rule can be re-run.
alter table products add column if not exists name_raw text;
