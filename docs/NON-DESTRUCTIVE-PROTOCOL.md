# Non-Destructive Development & Data Protection Protocol

**Applies to:** every Pharma code, schema, configuration and deployment change.  
**Baseline for this study:** `main` at `88640d9f0fb42357da6e9204a403de0789b67252`.

## 1. Absolute invariants

- Preserve all existing user-facing workflows unless an approved issue explicitly changes them.
- Never delete, truncate, silently rewrite or seed over production data.
- Never run migrations against production as part of research or competitor analysis.
- Never claim success without command output, test evidence or observed production result.
- Never mark a regulatory integration live without official acknowledgement.
- Never allow AI to write stock, money, prices, customer balances or supplier orders autonomously.
- Never break offline replay compatibility without a versioned migration and recovery strategy.

## 2. Required change classification

Every PR must declare:

- `UI_CSS_ONLY`: presentation-only change.
- `DB_WRITE=NO`: no database writes in research / read-only task.
- `MIGRATION=NO`: no schema migration.
- `CORE_MODIFICATION=NO`: existing POS, stock, sync or finance core untouched.
- `OFFLINE_COMPATIBLE`: offline queue and old client compatibility preserved.
- `EGYPTIAN_ERP_UNTOUCHED`: only where a change is explicitly limited to a non-Egypt environment.
- `DATA_LOSS=0`: mandatory invariant, not a substitute for verification.

If any declaration is false, explain why and obtain review before implementation.

## 3. Before change

1. Fetch exact default branch head and verify clean working tree.
2. Record base commit and target environment.
3. Read relevant source, routes, migrations, permissions and tests.
4. Identify all affected consumers and API contracts.
5. Capture baseline tests and representative read-only data invariants.
6. Confirm backup age and a tested restore path for data-affecting work.
7. Create a feature branch from the verified base.
8. Define rollback and feature-disable strategy.

## 4. During change

- Prefer additive modules, adapters, tables and nullable fields.
- Do not rename/drop existing fields in the same release as feature introduction.
- Use expand → backfill → verify → switch reads → later contract, only with approval.
- Use transactions and idempotency keys for financial / stock operations.
- Keep external integrations asynchronous and out of the sale critical path.
- Apply RBAC and branch scope in server handlers and queries, not only UI.
- Never log passwords, tokens, patient identifiers or payment secrets.
- Use synthetic data for tests and demos.
- Keep migrations reversible where feasible; document irreversible steps explicitly.
- Avoid adding dependencies without security, license and maintenance review.

## 5. Verification gates

Run the scripts that exist in the repository and record exact output:

- `npm run typecheck`
- `npm run build`
- `npm run test:e2e`
- `npm run test:i18n`
- `npm run test:loyalty`
- `npm run test:fefo`

Also run focused tests for the changed domain. A command not run must be labelled NOT RUN, not PASS.

For offline/sync changes test:
- no network;
- network drops mid-request;
- server commits but response is lost;
- duplicate operation replay;
- two tabs / two devices;
- browser restart;
- expired session;
- stale catalogue and changed price;
- stock conflict and human resolution;
- device storage reset / sequence recovery.

For stock and finance test:
- partial and full receive;
- partial and full return;
- transfer discrepancy;
- expired and near-expiry batches;
- negative stock boundaries;
- rounding and split payments;
- void/refund and reconciliation;
- branch scope and permission denial.

## 6. Database safeguards

- Research tasks are strictly read-only.
- Never run `db:seed` on a live database.
- Never run `db:migrate` on production without approved change window, verified backup and tested rollback/recovery.
- Capture schema version and table counts before/after approved data work.
- Compare key invariants and financial totals.
- Test restore in an isolated database, never over the live database.
- Do not use production customer/patient data in fixtures or external AI tools.

## 7. Deployment and rollback

1. Build and test the exact candidate commit.
2. Deploy to staging / preview first.
3. Run smoke and regression tests.
4. Confirm health, queue depth, logs, DB connectivity and integration status.
5. Deploy with a reversible release strategy.
6. Monitor and compare baseline metrics.
7. Disable the new feature or roll back application code if a gate fails.
8. Do not roll back schema destructively; use forward-compatible repair or restore only under incident procedure.

## 8. Evidence record template

| Field | Value |
|---|---|
| PR / issue | |
| Base commit | |
| Candidate commit | |
| Environment | |
| Data impact | |
| Migration | |
| Backup + restore proof | |
| Tests run | |
| Tests not run | |
| UI evidence | |
| API evidence | |
| Runtime evidence | |
| Rollback tested | |
| Reviewer | |
| Decision | PASS / BLOCKED / ROLLBACK |

## 9. Release blockers

Block release if:
- any existing critical flow regresses;
- duplicate or lost stock / payment / sale operation is observed;
- branch permission can be bypassed;
- backup restore is not viable for a data-affecting release;
- external compliance is represented as successful without authority acknowledgement;
- a test is reported as passing without having been run;
- production data changed outside the approved scope.
