-- The till offers four ways to pay a sale, and the drawer adds a customer's account: cash, card,
-- wallet, InstaPay, and credit. The constraint on sale_payments was written before InstaPay
-- existed, so an InstaPay sale passed validation and then died inside the transaction on this
-- check - a 500 the device could only report as "server error", and a sale that never reached the
-- books. The list now matches what the screen can pick, and the route refuses an unknown method
-- with a clear 400 before the transaction opens instead of coercing it to cash.
alter table sale_payments drop constraint if exists sale_payments_method_check;
alter table sale_payments add constraint sale_payments_method_check
  check (method in ('cash','card','wallet','credit','instapay'));

-- Older rows could only ever hold the four original methods; nothing to migrate.
