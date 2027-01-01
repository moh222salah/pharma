# Pharma Gap Analysis

**Baseline:** `main` at `88640d9f0fb42357da6e9204a403de0789b67252`  
**Method:** repository source + existing architecture/security documentation review.  
**No production database or live customer data was accessed or changed for this assessment.**

## 1. Executive summary

Pharma already has a meaningful operational core: barcode POS, branch-specific prices and stock, batch/expiry, FEFO, purchase receiving, transfers, returns, shifts, customer credit, loyalty, RBAC, audit, backup export and an offline sales outbox.

The highest-risk gaps are not cosmetic. They are proof of restore, breadth of offline operation, authority integrations, drug-master governance, accounting completeness, and controlled expansion into clinical / insurance workflows.

## 2. Strengths confirmed in source

| Area | Evidence found | Assessment |
|---|---|---|
| Offline sales | IndexedDB catalogue/outbox; service worker caches till shell; idempotent client IDs; server sync endpoint | Strong foundation; continue resilience testing |
| Sync sequencing | device ID, sequence and operation envelope; retry and conflict handling | Strong foundation; test multi-device and device recovery |
| Batch stock | batch per branch, expiry, quantity and cost | Core data model is suitable for traceability |
| FEFO | server-side nearest-expiry allocation and expired-batch refusal documented | Preserve; expand exception and recall tests |
| Purchasing | purchase orders receive against lines and create batch + stock movement | Preserve; add supplier/AP reconciliation |
| Transfers | dispatch and destination receipt are separate; discrepancy is recorded | Preserve; add transit aging and damage workflow |
| Returns | return restores original batch | Preserve; extend offline and refund reconciliation |
| Branch availability | `/api/availability` reports sellable/expired stock by active branch | Useful differentiator; add freshness and reservations |
| Permissions | server-side checks and branch scope documented | Strong baseline; add exhaustive negative tests |
| Audit | audit events and CSV export exist | Add tamper-evidence and retention controls |
| Backup | owner-only repeatable-read JSONL gzip export | Export exists; clean restore is still an open item |
| Regulatory queue | separate invoice and tracking channels with off/sandbox/live modes | Queue exists; live integration is not ready without credentials |
| Controlled register | migration and application references exist | Verify legal workflow and audit completeness |

## 3. Critical gaps and risks

### G0 — Backup restore is not yet proven

The existing security review explicitly says a full restore into a clean PostgreSQL server was not completed because the available pg_dump client version did not match the production server version.

**Risk:** a valid export file is not the same as a recoverable production system.

**Required:** use a matching PostgreSQL client/server major version in an isolated environment; restore to a clean disposable database; verify schema, constraints, indexes, row counts, hashes and representative business invariants. Record RPO/RTO. Never test restore against production.

### G0 — Regulatory integration is queued, not live-certified

The source has `einvoice` and `tracking` queues. The integration module comments state that live credentials have not been supplied and the live adapter refuses with `missing_config`; sandbox IDs are explicitly marked SBX.

**Risk:** a queue or sandbox mode must not be marketed as ETA/EDA production compliance.

**Required:** official authority onboarding, API specs, credentials in secret manager, sandbox certification, production acceptance, retry/reconciliation and legal review. Keep sale completion independent of external API availability.

### G0 — Offline scope is narrower than “entire ERP offline”

The architecture says the till is local-first while management screens read PostgreSQL and administration expects a connection. Sales and return queue paths exist; full offline purchasing, transfers, stock adjustments, users, settings and close/settlement are not proven.

**Risk:** describing all workflows as offline could mislead pharmacies and create inventory conflicts.

**Required:** publish a precise Offline Capability Matrix by workflow and device. Expand only after operation-specific conflict and authorization models exist.

### G1 — Egyptian medicine master data needs governance

A product table is not a verified national drug catalogue.

**Required data fields:** registered product identifier, Arabic/English trade name, active ingredient(s), strength, dosage form, route, pack size, manufacturer/MAH, GTIN/barcodes, registration status, source, source version, effective date, update date and provenance. Store alternative relationships separately from exact product identity.

### G1 — Drug alternatives and clinical safety are not proven

Do not equate text search or same ingredient with safe substitution.

**Required:** distinguish exact generic equivalence, same ingredient/different strength, same therapeutic class and non-equivalent alternatives. Display source and reason. Require pharmacist confirmation. Add contraindication and interaction services only with licensed/current sources and clinical governance.

### G1 — Accounting ERP completeness is not established

Cash movement, customer ledger and purchase orders do not prove a double-entry general ledger or complete supplier AP.

**Required:** chart of accounts, balanced journal entries, posting rules, AP/AR aging, bank/cash reconciliation, tax ledger, period close, trial balance, branch cost centers and consolidated statements. Reconcile against existing sales, returns, stock valuation and payments before enabling postings.

### G1 — Supplier intelligence and forecasting are missing / unproven

Minimum stock alerts are not a predictive purchasing engine.

**Required:** normalized supplier offers, net landed cost, bonuses, credit terms, lead time, availability, expiry conditions, historical sales, seasonality, stock coverage, safety stock and forecast confidence. Generate draft orders for approval; never silently place an order.

### G1 — Security maturity has open work

The current security review records no two-factor authentication, no shared/global rate limiter, and no CSP reporting endpoint; audit immutability is not guaranteed by the database.

**Required:** MFA, session/device revocation, shared rate limits, CSRF review, CSP report endpoint, append-only/tamper-evident audit, backup encryption and access logging. Threat-model each item before implementation.

### G2 — Insurance, delivery, B2B and e-commerce are expansion domains

These require distinct workflows, integrations and operational ownership. They should not be represented as complete by adding a navigation item.

**Required:** domain model, legal review, payment/refund flow, consent, branch availability, order lifecycle, reconciliation and support operations.

## 4. Prioritized gap register

| ID | Gap | Priority | Risk | Dependencies | Definition of done |
|---|---|---|---|---|---|
| GAP-001 | Clean restore rehearsal | P0 | Data recoverability | Matching PostgreSQL tooling, isolated DB | Restore passes, invariants and counts match, RPO/RTO documented |
| GAP-002 | ETA production readiness | P0 | Tax compliance | Authority onboarding, credentials, specs | Sandbox and production evidence; reconciliation report |
| GAP-003 | EDA tracking readiness | P0 | Drug traceability | EDA access, DataMatrix lifecycle specs | Pack-level scan / event / exception / reconciliation verified |
| GAP-004 | Offline scope contract | P0 | Operational data conflicts | Workflow inventory, product decision | Every workflow labelled online/offline/queued/read-only with tests |
| GAP-005 | Sync chaos and multi-device tests | P0 | Duplicate/lost operations | Existing sync engine | Retry, duplicate, clock drift, tab contention and conflict tests pass |
| GAP-006 | Egyptian drug master | P1 | Catalogue accuracy | Licensed/official source and data rights | Provenance, versioning, deduplication, update and rollback |
| GAP-007 | Procurement intelligence | P1 | Stock-outs / overstock | Sales history, supplier terms | Explainable proposals backtested and approved by user |
| GAP-008 | General ledger / AP / AR | P1 | Incorrect profit/accounting | Accounting policy and chart of accounts | Balanced posting and reconciled statements |
| GAP-009 | Alternatives and clinical checks | P1 | Patient safety | Trusted data license and pharmacist governance | Clinically reviewed matching and audit trail |
| GAP-010 | Security hardening | P1 | Account/data compromise | Threat model | MFA, shared rate limit, audit integrity, session revocation |
| GAP-011 | Insurance | P2 | Claims and reimbursement | Payer contracts/API | End-to-end authorization-to-remittance |
| GAP-012 | Delivery / B2B / e-commerce | P2 | Order and cash leakage | Payment/courier partners | Order-to-delivery/refund/settlement reconciliation |
| GAP-013 | AI analytics | P2 | Incorrect decisions/data leakage | Metrics layer, RBAC, audit | Read-only, permission-scoped, source-linked and evaluated |

## 5. Recommended order

1. Prove recovery and existing sync reliability.
2. Make regulatory state honest and production-ready only with official access.
3. Freeze the exact offline capability contract.
4. Govern Egyptian drug data.
5. Add procurement recommendations.
6. Establish finance posting architecture.
7. Add pharmacist-supervised clinical intelligence.
8. Expand into insurance, delivery, B2B and AI analytics.

## 6. Explicit non-goals for the first release

- No rewrite of POS or inventory core.
- No silent price or stock mutation by AI.
- No auto-substitution or clinical decision without pharmacist review.
- No automatic supplier purchase order submission.
- No fake ETA/EDA success state.
- No offline writes to shared inventory without a conflict model.
- No use of real patient data in competitor demos or test fixtures.

## 7. Exit criteria

The gap analysis is closed only when each gap has a linked implementation PR, automated tests, migration/rollback plan if applicable, operator documentation, and production evidence. A roadmap item alone is not completion.
