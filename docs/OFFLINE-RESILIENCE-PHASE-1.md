# Offline resilience — implementation record

## Baseline

- Base branch: `main`
- Base commit: `cf8cd67a561709435d40b6cbeec70cd7878f049e`
- Working branch: `feat/offline-resilience-phase-1`
- Existing local persistence: IndexedDB v1 with `catalog`, `outbox`, `returns`, and `meta` stores.
- Existing sale idempotency: `sales.client_id` unique on the server.
- Confirmed plan gap: offline shift closing and a sequenced per-device operation queue were not implemented in the baseline README.

## Changes in this phase

- IndexedDB schema upgraded to v2 without deleting existing stores or records.
- Added an `operations` object store keyed by `op_id`.
- Added a stable device identifier stored in IndexedDB metadata.
- Added a monotonically increasing per-device sequence allocated in the same IndexedDB transaction that stores each queued operation.
- Added typed operation envelope fields: `op_id`, `device_id`, `seq`, `branch_id`, `type`, `occurred_at`, `schema_version`, and `payload`.
- Added pending-operation listing, patching, and acknowledgement deletion helpers.
- Added a browser persistent-storage request and a status check.

## Safety properties and limits

- Existing sale records remain in the original `outbox` store and retain their existing `client_id` behavior.
- The upgrade is additive; it does not clear or rewrite existing IndexedDB data.
- A local sequence only orders operations from one device. It is not a cross-device lock and does not prevent two offline cashiers from selling the same final unit.
- The browser may refuse persistent storage. IndexedDB is not a substitute for a tested backup/export and restore procedure.
- The operation queue is a local persistence primitive. The server applies only the implemented shift open/close operations; the offline POS currently queues those operations and syncs them after reconnect. This slice still requires the dedicated browser E2E test to pass against an authenticated test database.
- No production database migration, production deployment, tax setting, ETA/EDA credentials, or owner-supplied hardware details were changed.

## Server inbox addition

- Added `db/migrations/002_sync_operations.sql` with unique constraints on `op_id` and `(device_id, device_seq)`.
- Added authenticated `POST /api/sync/operations`, enforcing branch access, supported operation types, schema version, timestamp, and payload shape.
- The endpoint stores an immutable payload hash and returns the prior acknowledgement for an identical retry; a reused operation ID or device sequence with different content returns HTTP 409.
- The endpoint applies `shift.open` and `shift.close` in the same transaction as the durable inbox write, checks the caller's shift permission, validates non-negative finite cash values, and returns a stable stored result on retries. `cash.move`, `return`, `count`, and `receive` remain receipt-only and are not enabled as applied business operations.

## Follow-up fixes in the same working branch

- Rejected offline returns are retained in IndexedDB and marked with a conflict instead of being deleted on HTTP 400/403/404/409.
- Pending indicators now include queued returns.
- Shift routes enforce the `shifts.own` permission and reject negative or non-finite opening/count values.

## Required next implementation gates

1. Add safe processors for cash movements, returns, counts, and receiving with full business invariants before enabling them in the client.
2. Reconcile expected/counted cash with all payment, refund, and cash movement types and validate the submitted snapshot against server totals.
3. Add reconnect, reload, duplicate-send, lost-response, reverse-order, and device-restart tests.
4. Prove the full eight-step Offline Survival Test from the project plan on a clean test database and record evidence.

## Verification status

- GitHub branch creation: confirmed.
- GitHub commits: confirmed (see commit history on the working branch).
- TypeScript build, browser E2E, real printer, multi-device race, and live database migration: **not run in this environment**.
