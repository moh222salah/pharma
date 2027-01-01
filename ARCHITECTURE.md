# Architecture

## Shape

```
Browser (till)                      Vercel (Next.js)                Postgres
--------------                      ----------------                --------
POS UI  --reads-->  IndexedDB  <--sync-->  /api/sales  --writes-->  sales, sale_lines
        --writes->  outbox                   /api/returns            batches, stock_movements
Service worker caches the shell,            /api/shifts             shifts, audit_log
static chunks and the till document         /api/bootstrap          sync_conflicts
```

One Next.js app. Server components render the management screens directly from Postgres; the till is a client component because it has to work with no network.

## The offline model

1. **Catalogue snapshot.** On load the till fetches `/api/bootstrap` (products, price for the branch, stock per batch, tax rates, receipt header, open shift) and stores it in IndexedDB. If the fetch fails, the last snapshot is used and the UI says it is running from the device.
2. **Sales are local first.** Completing a sale writes a `PendingSale` to the `outbox` store with a `client_id` generated on the device, then tries to push it. The receipt is shown from local data, so printing never waits on the network.
3. **Sync.** A push loop sends outbox items oldest first. Network errors stop the loop and leave the items queued; a 5xx also leaves them queued; a 4xx marks the item as a conflict so it is visible instead of silently retried forever.
4. **Idempotency.** `sales.client_id` is unique. A duplicate push returns the existing sale id instead of inserting again, so a retry after a lost response cannot double count.
5. **Stock on the server.** Each sale line is allocated to batches by the server as well, nearest expiry first. If the device and the server disagree (an offline device sold the last unit), the sale is still stored — the physical sale already happened — and the difference is written to `sync_conflicts` and shown on the reports screen.
6. **App shell.** The service worker caches `/_next/static/*` and the till document, so the till opens with no connection at all. `RegisterSW` waits for the worker to control the page and then caches the current document explicitly.

## Organizations and isolation

The system serves more than one institution. An **organization** owns its branches, people,
catalogue, stock, sales, purchases, chat and settings, and PostgreSQL enforces that boundary rather
than the screens: every tenant table carries `org_id`, Row-Level Security is enabled and forced on
all 48 of them, and the application runs its queries as `pharma_app`, a role that owns nothing and
may not bypass the policy. Every foreign key between tenant tables is composite on `(org_id, …)`, so
a row cannot even point at another organization's row.

A request's organization comes from its session: `app_session(token)` is one of two
`SECURITY DEFINER` functions (the other is the sign-in lookup), and it only returns a row when the
session's organization matches the person's. The data layer then opens every query inside a
transaction that sets `role` and `app.org_id` for that transaction alone, which is what makes the
guarantee survive a pooled connection. The full design, the list of doors that are not fenced, and
the proof are in `docs/MULTI-TENANT.md`.

## Data model

- `branches`, `users` (role: owner/manager/cashier, optional branch), `sessions`
- `products`, `product_prices` (per branch), `batches` (per branch, batch number, expiry, quantity, cost)
- `sales`, `sale_lines`, `sale_payments`, `returns`, `return_lines`
- `stock_movements` — every quantity change with its kind (sale/return/receive/adjust) and reference
- `shifts` (one open shift per user), `sync_conflicts`, `settings`, `audit_log`, `login_attempts`

Money is stored as `numeric(12,2)`; quantities are integers. Line totals are computed on the device and stored as charged, with the server price recorded in `sync_conflicts` when they differ.

## Transfers, purchases and printing

- A transfer moves a batch out of the sending branch when it is sent (`transfer_out`) and into the receiving branch only when the receiver confirms (`transfer_in`), creating the batch there if it does not exist. A short receipt is written to `transfers.discrepancy` instead of being silently corrected.
- A purchase order holds ordered quantities; receiving a line requires a batch number and an expiry, produces the batch and a `receive` movement, and moves the order to `partial` or `received`.
- Receipts print as ESC/POS bitmaps: the browser draws the receipt on a canvas at printer width (576 dots for 80mm), thresholds it to 1 bit, and wraps it in `GS v 0`. Bytes go to a USB printer over WebUSB when one is authorised, otherwise the job is stored in `print_jobs` for the queue screen or a local bridge. A reprint creates a new job with a mandatory reason and writes `print.reprint` to the audit log; it never creates a second sale.

## Routes

`/[locale]/login`, `/[locale]/today`, `/pos`, `/sales`, `/returns`, `/products`, `/stock`, `/shifts`, `/reports`, `/users`, `/audit`, `/receipt/[id]`.

API: `auth/login`, `auth/logout`, `bootstrap`, `sales` (POST idempotent, GET list), `sales/[id]`, `returns`, `shifts`, `products`, `stock`, `reports`, `users`, `branches`, `health`.

## Customer profile and loyalty API

| Method | Path | Who | Shape |
| --- | --- | --- | --- |
| GET | `/api/loyalty/customer?q=` | cashier | `{ customers: [{ id, name, phone, points }] }` — phone-normalised substring or name trigram search |
| GET | `/api/loyalty/customer?id=` | cashier | `{ customer: { id, name, phone, points, last_purchase, outstanding }, settings, quote }` |
| POST | `/api/customers` | cashier | `{ name, phone, alt_phone?, gender?, birthdate?, email?, governorate?, address?, tags?[] }` → `{ ok, customer_id, customer, duplicate }`; a phone already on file returns that customer with `duplicate: true` |
| GET | `/api/loyalty/settings` | any signed-in | `{ settings: { earn_per_point_egp, point_value_egp, max_redeem_percent, tiers_enabled } }` |
| PATCH | `/api/loyalty/settings` | manager (`settings.manage`) | same body → `{ settings }`, audited |
| POST | `/api/loyalty/rebuild` | manager | `{ customers, entries }` — replays the ledger and reports what it found |

Sales accept `customer_id` and `redeem_points`. The server validates the redemption against the
configured cap, writes the negative ledger entry with key `sale:<id>:redeem`, and earns with key
`sale:<id>:earn`, both inside the sale's own transaction, so a sale synced twice earns once.
A return appends `return:<returnId>:reverse` for the points the returned lines earned.

Tables: `customers` (organisation, normalised phone unique per organisation, trigram indexes on
name and phone), `customer_prescriptions`, `loyalty_settings`, `points_ledger` (append-only,
`idempotency_key` unique, `balance_after` recorded for audit). Migration `db/migrations/021_loyalty.sql`.
