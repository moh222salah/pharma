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
- The operation queue is a local persistence primitive in this phase. It is **not yet connected** to the server sync API or the shift open/close UI. Do not treat offline shift close as delivered until those integrations and end-to-end tests land.
- No production database migration, production deployment, tax setting, ETA/EDA credentials, or owner-supplied hardware details were changed.

## Required next implementation gates

1. Connect shift open/close and cash movements to this queue; keep the current online API path as the acknowledgement path.
2. Add server-side idempotent ingestion with uniqueness on `op_id` and `(device_id, seq)`, per-operation authorization, durable result records, and exception handling.
3. Make shift close calculate and persist the local expected/counted cash snapshot, then reconcile against server totals without silently rewriting the cashier's submitted count.
4. Add reconnect, reload, duplicate-send, lost-response, reverse-order, and device-restart tests.
5. Prove the full eight-step Offline Survival Test from the project plan on a clean test database and record evidence.

## Verification status

- GitHub branch creation: confirmed.
- GitHub commits: confirmed (see commit history on the working branch).
- TypeScript build, browser E2E, real printer, multi-device race, and live database migration: **not run in this environment**.
