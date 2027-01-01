# Changelog

## 2027-01-02 — isolation hardening

See docs/MULTI-TENANT.md: migration renumbered to 045, rollback fixed, sign-out and fresh-install
faults fixed, per-organization browser storage.

## Multi-tenant isolation

- Every institution is an organization. All 48 tenant tables carry `org_id`, and PostgreSQL
  Row-Level Security (enabled and forced) decides what a request may see: the application runs as
  `pharma_app`, which owns nothing and cannot bypass the policy, so a query that forgets its scope
  returns nothing instead of everything.
- Composite foreign keys on `(org_id, …)` for all 82 relations between tenant tables: a sale cannot
  point at another organization's product, even when handed the id.
- Identity is per organization: email, sku, branch code, settings key, roles and every document
  number are unique inside an organization.
- A session is bound to its organization and only resolves when the person's organization matches.
  The branch a person switches to is checked against it on every request.
- Organizations are provisioned in one transaction (organization, roles, first branch, owner,
  settings) by a platform administrator; the generated password is shown once.
- Sign-in asks for an organization code only when one email belongs to more than one.
- The existing shop becomes the organization `pharma`; the migration is additive, deletes no row,
  and `045_multi_tenant.down.sql` restores the previous schema exactly.
- `npm run test:isolation` creates a second organization and proves, against the running app and the
  database, that it cannot be reached from the first.

## Desktop and PWA
- Installable app with a bilingual install banner and new icons
- Service worker stores only login, cashier and shifts; updates wait for a tap
- Owner's full backup, manual or on an interval, with a restore script
- Tauri desktop window (see `desktop/`)

## Phase 5 — integrations and compliance

- The electronic invoice and the tracking system each get an adapter, a mode (off, sandbox,
  live) and their own queue. Every sale drops both documents inside its own transaction, so a
  document cannot be lost and an adapter cannot fail a sale or a print.
- Sending happens in a separate drain, oldest first; a document that fails keeps its place and
  its reason instead of being skipped.
- The live adapter refuses with "the authority's credentials are not set" rather than inventing
  a receipt number. The sandbox adapter marks its references SBX- so nothing pretends to be an
  official document.
- New integrations screen: mode per adapter, queued/sent/failed counts, the queue with each
  document's status and reason, and the last run.
- Audit log and regulatory log export as CSV (regulatory carries item, batch, expiry, tax and
  invoice serial per line).

## Phase 4 — several branches and hard sync

- Print jobs get a queue number and invoices get a serial, so a cashier can say "الوظيفة 22".
- Every sync conflict is now a task: a sentence with the item and both prices, one control
  that closes it with the decision that settled it, and a count of what was closed.
- New availability screen: where an item is right now, per branch, with valid and expired
  units counted separately and the nearest expiry. Reachable from stock and from the menu.
- Transfers accept a source branch in the link, so a transfer can start from availability.
- The till lists sellable items first; an item whose shelf is entirely expired no longer
  sits at the top of the grid.
- The screen crawl now fails on a server error, not only on a broken link.
- `TEST-REPORT.md` documents the five sync failure scenarios and their results.

## 1.1.0

- Branch transfers: send from one branch, confirm receipt at the other, discrepancy kept on the record.
- Suppliers and purchase orders with receiving against the order; every received line produces a batch and a movement.
- ESC/POS printing: rasterised Arabic receipt, print queue that survives a printer being off, WebUSB delivery, reprint with a logged reason.
- Hard constraints enforced: no sale without an open shift (a shift opened offline travels with the first sale), expired batches are never sold and are shown as expired, sales carry the device id.

## 1.0.0

- Offline-first till: sales written to IndexedDB, synced by client id, proven with a network-off test.
- Batch and expiry tracking with first-expiry-first-out allocation on both device and server.
- Per-branch prices and stock; stock receiving with batch, expiry, cost and supplier.
- Returns with batch restocking and partial refunds.
- Shifts with opening cash, expected cash, counted cash and variance.
- 80mm receipt layout, browser printing, receipt reprint page.
- Server-side RBAC for owner / branch manager / cashier, audit log, login throttling.
- Arabic RTL interface with an English switch, EGP formatting with Western digits.
- Reports: takings per branch, payment mix, best sellers, shifts, expiry, sync conflicts.
