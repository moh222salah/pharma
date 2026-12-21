# Changelog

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
