# Closing report

1. **What this is.** A pharmacy POS and stock system for several branches: offline-first,
   Arabic-first with English at the same quality, EGP, per-product tax, batches and expiry with
   FEFO, per-branch stock and prices, shifts and cash closing, returns, 80 mm receipts, server-side
   roles and an audit trail.
2. **Where it runs.** https://pharma-phi-three.vercel.app — repository
   https://github.com/moh222salah/pharma (private), branch `main`, commit `edf0251`. CI
   (`.github/workflows/ci.yml`: typecheck and build) is green on that commit.
3. **Tests, all against the live deployment, all green on 33537ef.** 40 checks in nine files:
   phase 0 (8), sync (4), phase 2 (4), phase 3 (6, including the screen crawl that fails on a
   server error as well as on a broken link), i18n and labels (5), chaos (6), integrations (4),
   the demo day (1), the offline survival day (1), and the dead-link walk (1). `TEST-REPORT.md`
   has the detail and what is not covered.
4. **Measured on the production build at 390 px, 4G, 4× CPU.** Dashboard LCP 436 ms, CLS 0;
   till LCP 704 ms, CLS 0.00014; a tap on the till resolves in about 15 ms. No horizontal scroll
   at 360/390/768/1440 on any screen; no control under 44 px; zero console errors; accessibility
   clean on all 17 screens (labels, one h1, heading order, focus visible).
5. **Security and backup.** Every data route is behind a session and a permission; branch scope is
   enforced server-side; HSTS, CSP, nosniff, DENY framing, and a strict referrer policy are live.
   The backup exports 33 tables and 9,461 rows and reads them back identical; a full restore into a
   fresh server is not proven because the shell's `pg_dump` is older than the database.
6. **Blocked on the owner.** Live e-invoice and live pharmaceutical tracking need his credentials:
   for the invoice, the tax authority's client id and secret plus the branch's registration number;
   for tracking, the system's endpoint and the account's credentials. Until then both adapters
   refuse honestly (`missing_config`) and every document waits in an ordered queue. Everything
   else in phase 5 — the queue, the ordering, the retry, the audit export, the regulatory export —
   works without them.
7. **Also needed from him:** branch and terminal list, the current program's item and balance
   export, printer and scanner models, whether he sells scheduled (controlled) items, and the
   receipt header details (trade name, licence, tax registration).
8. **CI.** `.github/workflows/ci.yml` runs typecheck and build on every push to `main`; the
   end-to-end suite runs against the deployment because it needs the database and a signed-in
   session.
