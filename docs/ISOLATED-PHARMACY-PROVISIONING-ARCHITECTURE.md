# Pharma — Isolated Pharmacy Provisioning Architecture

**Document ID:** PHARMA-ARCH-TENANT-001  
**Version:** 1.0  
**Status:** Approved engineering target; implementation not yet production-enabled  
**Repository baseline:** `main` at `ce0201e41b82c7920abde64ce6bc6c9a25acda31`  
**Scope:** New-pharmacy registration, first installation, tenant database provisioning, authentication, legacy isolation, and safe rollout.

---

## 1. Executive decision

A new pharmacy must receive a **dedicated PostgreSQL database**. A central control-plane database stores only tenant registry, provisioning state, domain/code mapping, and platform-level operational metadata. It must not store pharmacy sales, stock, customers, suppliers, invoices, prescriptions, or operational settings.

This is intentionally stronger than adding `organization_id` to the current shared schema. The current application uses one `DATABASE_URL` and generic `q()`, `one()`, and `tx()` helpers that execute against that one database. The current schema has global uniqueness and global settings in places such as users, branches, products, and settings. A shared-database tenant flag alone would not make those existing query paths safe.

### Required isolation boundary

| Layer | Control plane | Each pharmacy tenant database |
|---|---|---|
| Tenant identity / slug / status | Yes | Tenant metadata only |
| Database locator / secret reference | Yes | No |
| Pharmacy profile / branches | No | Yes |
| Owner, staff, sessions, roles | No | Yes |
| Products / prices / batches / stock | No | Yes |
| Sales / returns / purchases / shifts | No | Yes |
| Customers / suppliers / prescriptions | No | Yes |
| Settings / audit / sync / Tawasul | No | Yes |
| Backups | Registry metadata only | Separate backup set per tenant |

**Invariant:** a request for tenant A must never acquire tenant B's pool, execute against tenant B's database, or return tenant B's data. A tenant identifier supplied by a browser is never, by itself, authorization.

## 2. Current source findings

The following are source-level findings from the repository baseline:

1. `src/lib/db.ts` creates a single main pool from `DATABASE_URL`, plus a separate demo pool from `DEMO_DATABASE_URL`.
2. `q()`, `one()`, `connect()`, and `tx()` resolve through the same request-level main/demo pool; they do not resolve a pharmacy tenant.
3. `src/lib/auth.ts` stores users and sessions in the selected application database. The current login looks up a user by email without a mandatory pharmacy code/tenant selector.
4. `db/migrations/001_init.sql` defines global keys/uniqueness for users, branches and products, and a global `settings(key)` primary key.
5. `src/app/api/bootstrap/route.ts` reads products, branches, customers and settings without an organization scope.
6. The current `/[locale]/login` is an existing-shop sign-in page, not a new-pharmacy registration workflow.
7. Open PR #29 (`feat/pharmacy-first-run-onboarding`) proposes an empty-install first-run wizard. Its own description correctly states that it does not provide tenant isolation and refuses to register another pharmacy in an initialized database. It is not the implementation of this architecture and must not be represented as multi-tenant support.

These findings mean that enabling registration on the existing shared database would be unsafe.

## 3. Target topology

```text
Browser / PWA
    |
    | public pharmacy code + owner credentials (login)
    | registration payload (new pharmacy)
    v
Pharma Web / API
    |
    +---- Control Plane DB
    |       - tenants registry
    |       - tenant domains/codes
    |       - provisioning requests + idempotency
    |       - platform session-to-tenant routing metadata (if adopted)
    |       - secret references (never raw credentials)
    |
    +---- Tenant Resolver
    |       - validates signed tenant context
    |       - resolves tenant status
    |       - obtains secret from secret manager
    |       - returns tenant-specific pool
    |
    +---- Tenant A PostgreSQL DB  (existing pharmacy / legacy)
    +---- Tenant B PostgreSQL DB  (new pharmacy)
    +---- Tenant C PostgreSQL DB  (new pharmacy)
```

The control plane is a separate database and credential boundary. It must not reuse the existing pharmacy database as a registry. The existing production database remains the dedicated database of the current pharmacy (the legacy tenant); it is not cleared, cloned, or merged into a new tenant.

### 3.1 Database provisioning adapter

Database creation is provider-specific. Introduce a server-only adapter contract such as:

- `createTenantDatabase({ tenantId, region, idempotencyKey })`
- `getTenantDatabaseStatus({ providerResourceId })`
- `deleteTenantDatabase({ providerResourceId })` — disabled in production until a separately approved retention/deletion policy exists.
- `getTenantConnectionSecret({ providerResourceId })`

The adapter must use the selected managed PostgreSQL provider's supported API. Do not assume that `CREATE DATABASE` is permitted from the app's ordinary database role; do not put a provider-admin connection string in the browser or tenant runtime. The actual provider adapter remains an explicit infrastructure dependency until the hosting/database provider and its provisioning credentials are verified.

### 3.2 Secret handling

- Store only a secret-manager reference in the tenant registry.
- Never store a plaintext database URL in a tenant row, log, response, cookie, analytics event, or client bundle.
- Restrict the control-plane credential to registry operations.
- Restrict each tenant credential to that tenant database only.
- Rotate credentials without changing tenant identity.
- Do not expose database names, hosts, or connection strings in registration responses.

## 4. Control-plane data model

The control plane should contain only the following minimum entities (final SQL is a later reviewed migration):

### `tenants`

- `id uuid primary key`
- `public_code text unique not null` — non-secret pharmacy selector
- `slug text unique not null`
- `display_name text not null`
- `status text not null` — `provisioning | migrating | ready | suspended | failed | decommission_pending`
- `provider_key text not null`
- `provider_resource_id text unique`
- `connection_secret_ref text not null`
- `schema_version text`
- `created_at`, `ready_at`

### `provisioning_requests`

- `id uuid primary key`
- `idempotency_key text unique not null`
- `tenant_id uuid`
- `owner_email_normalized text not null`
- `payload_fingerprint text not null` — hash only; no password or sensitive payload.
- `status text not null`
- `failure_code text`
- `created_at`, `updated_at`, `completed_at`

### `tenant_domains`

- `id uuid primary key`
- `tenant_id uuid not null`
- `hostname text unique not null`
- `verified_at timestamptz`
- `is_primary boolean not null`

### Optional `platform_sessions`

Only if the routing/session design needs central session lookup: store token hashes, tenant ID, expiry and revocation metadata. Never store raw session tokens. The actual user, role and permissions remain in the tenant database.

No tenant-owned business table belongs in the control plane.

## 5. Tenant database contract

Each new tenant database is initialized from the same versioned Pharma migration set. It contains the existing application schema and all pharmacy-owned data. New databases start with **zero business records**:

- zero products imported from another pharmacy;
- zero batches and stock;
- zero sales, invoices, returns or purchases;
- zero customers and suppliers;
- zero staff accounts other than the new owner;
- zero shifts and cash movements;
- zero branch-specific settings from another tenant.

The setup process creates only:
1. the tenant's organization metadata row (if retained inside the tenant DB for local integrity);
2. the first branch;
3. the owner account and locked owner role;
4. required default roles/permission rows;
5. tenant-specific settings derived from the registration form and safe product defaults;
6. an initial audit event;
7. the tenant's own migration ledger.

A public reference catalogue may be offered later as an explicitly opt-in, read-only source. It must not silently seed another pharmacy's private catalogue, pricing, stock, suppliers, or customer data. This is outside the first-install transaction.

## 6. Registration and installation user journey

### Entry screen

The login screen has two distinct paths:

- **Existing pharmacy:** enter pharmacy code, email, and password; resolve only that tenant.
- **New pharmacy:** open `/[locale]/register` and begin a new tenant installation.

Do not overload "add branch" or "add user" with this flow.

### Registration wizard

**Step 1 — Pharmacy identity**
- Legal/commercial pharmacy name (Arabic and English where available).
- Display name.
- Owner/contact phone.
- Country and operating region (initial release Egypt / EGP).
- Address and optional tax/commercial registration fields, collected only where needed.
- Unique pharmacy slug/code generated server-side and checked for collision.

**Step 2 — First branch**
- First branch Arabic/English name.
- Address, phone and optional branch code.
- The first branch is marked as the tenant's main branch.
- Branch creation is part of the same tenant bootstrap transaction.

**Step 3 — Owner account**
- Owner full name.
- Email normalized and validated.
- Password policy and confirmation.
- Explicit acceptance of terms/privacy notices.
- Do not reveal whether an email belongs to another pharmacy.

**Review and create**
- Show a review summary before the irreversible provisioning request.
- The browser generates or receives an idempotency key and reuses it for retries.
- Disable duplicate submission while a request is in flight.
- Never send passwords to logs, telemetry, support traces, or the control-plane payload fingerprint.

### Successful completion

The user sees a progress state with honest phases:
1. Reserving pharmacy identity.
2. Preparing isolated database.
3. Installing Pharma schema.
4. Creating the first branch and owner.
5. Verifying isolation and readiness.
6. Opening the new pharmacy.

Only after status is `ready` may the server establish the owner session and redirect to the new tenant's `/[locale]/today` route. No login or dashboard session may be issued for `provisioning`, `migrating`, or `failed` tenants.

## 7. Provisioning state machine and failure recovery

Allowed transitions:

```text
requested -> reserved -> provisioning -> migrating -> bootstrapping -> verifying -> ready
                       |             |              |             |
                       +-------------+--------------+-------------+-> failed
failed -> retryable (same request + same idempotency key, after reconciliation)
ready -> suspended -> ready
ready -> decommission_pending (separate approved retention workflow only)
```

Requirements:

- Every state transition is persisted in the control plane.
- Provider operations are idempotent and reconciled by provider resource ID.
- The same idempotency key cannot create two databases or two owners.
- A retry resumes the existing request; it must not create a second tenant.
- A failed tenant remains inaccessible. Never route users to a half-installed database.
- Do not automatically drop a partially created database on failure; mark it quarantined for inspection and safe cleanup.
- Emit structured events with tenant/request IDs only; redact personal data and secrets.
- Rate-limit registration by IP and verified contact where available.
- Use CAPTCHA / bot protection at the edge when public signup is enabled.

## 8. Atomic tenant bootstrap

After the provider creates the isolated database and the complete migration set is applied, run one database transaction on that tenant database:

1. Acquire a transaction-scoped advisory lock for the bootstrap operation.
2. Assert the tenant DB has no owner, no active branch and no business records. If it is not empty, abort without modifying it.
3. Insert the tenant's organization metadata.
4. Insert the first branch.
5. Insert the owner user with a secure password hash.
6. Bind the owner to the first branch and owner role.
7. Insert the minimal default settings for this tenant only.
8. Insert the audit record.
9. Mark the tenant-local bootstrap marker complete.
10. Commit.

The control-plane tenant state changes to `ready` only after a separate verification step confirms:
- expected schema version;
- exactly one initial owner and one initial branch;
- owner-to-branch relationship is valid;
- tenant identity matches registry;
- no unexpected business rows exist;
- a tenant-specific connection can read its own bootstrap marker.

If any SQL step fails, rollback the tenant bootstrap transaction. Do not leave an owner without a branch or a branch without an owner.

## 9. Runtime tenant resolution and query isolation

This is the highest-risk application refactor.

### 9.1 Tenant selection

- Login requires a pharmacy public code/slug plus email and password. Email alone is not a tenant selector.
- The server resolves the code in the control plane, verifies `status = ready`, then authenticates against that tenant DB.
- The resulting session is cryptographically bound to the tenant ID. A client-supplied tenant ID without a valid signed context/session is rejected.
- Every authenticated request resolves its tenant before any tenant-owned query.
- Tenant IDs in URLs, request bodies, local storage, IndexedDB, sync messages, or headers are hints only; server-side session binding is authoritative.

### 9.2 Database access layer

Refactor `src/lib/db.ts` from a global `mainPool()` into an explicit tenant-aware database context:

- `getTenantPool(tenantId)` resolves a pool from the trusted registry and secret manager.
- `withTenant(tenantId, fn)` provides an explicit context for authenticated requests and background jobs.
- `q/one/tx/connect` must fail closed when a tenant-owned query has no resolved tenant context.
- Provisioning/control-plane queries use a separate, explicit `controlPlaneQuery` API. They must not fall through to the tenant query helpers.
- Background jobs, cron tasks, exports and webhook handlers must receive an explicit tenant ID; they must never inherit an arbitrary request's tenant.
- Pool cache is keyed by immutable tenant ID, has bounded size/idle eviction, safe shutdown, and secret-rotation handling.
- No global fallback to the legacy database is allowed when tenant resolution fails.

A request-scoped context may use AsyncLocalStorage, but context propagation must be tested across Next.js route handlers, server components, async callbacks and parallel operations. Prefer explicit tenant parameters at domain boundaries where possible.

### 9.3 Defense in depth

Dedicated databases are the primary isolation boundary. Additionally:
- tenant database credentials cannot access another tenant database;
- database roles have least privilege;
- tenant-local branch authorization remains enforced in server APIs;
- PostgreSQL RLS may be added inside each tenant DB for branch/row-level protections where technically justified, but it is not a substitute for selecting the correct database;
- raw SQL and dynamic table names are reviewed;
- error responses do not reveal whether another tenant has a user, product, invoice or customer.

## 10. Full application surface audit

Before tenant routing is enabled, inventory and convert every tenant-owned access path:

- login/logout/session refresh/impersonation;
- bootstrap, products, prices, batches and catalogue;
- POS, sales, sale lines, payments, voids and returns;
- shifts, cash movements and reconciliation;
- purchases, suppliers, receiving and supplier returns;
- branches, transfers and branch stock;
- customers, customer ledger, prescriptions and loyalty;
- settings, receipt configuration, tax, numbering and feature flags;
- users, roles, permissions and branch scope;
- audit log, reports, exports and regulatory exports;
- backup/restore and file/object storage;
- offline outbox, pull/push sync, conflict resolution and device identity;
- Tawasul conversations, messages, media and product links;
- notifications, scheduled jobs and external integrations.

A route is not complete merely because its main SQL query is tenant-aware. All joins, subqueries, aggregate queries, secondary reads, exports, background jobs and write paths must be included.

## 11. Offline-first and PWA isolation

Offline support must never weaken tenant separation:

- Namespace IndexedDB databases/stores by tenant ID and branch ID.
- Bind every outbox operation to tenant ID, branch ID, device ID and schema/protocol version.
- Server rejects a sync envelope whose tenant does not match the authenticated session.
- On tenant switch/logout, clear only the active tenant's private cache according to a tested policy; do not expose cached data on the next pharmacy's login.
- Service-worker caches for authenticated HTML/API responses must not be shared across tenant contexts.
- Never replay one tenant's outbox against another tenant.
- Test two pharmacies on the same browser/device, including offline logout, browser restart, expired session and tenant switching.

## 12. Legacy/current pharmacy protection and migration

The existing production database is treated as **one dedicated legacy tenant database**, not as a shared pool for new registrations.

Migration sequence:
1. Read-only inventory of current schema, row counts, key relationships, constraints, migration version and storage dependencies.
2. Verified full backup plus restore rehearsal into a separate isolated database.
3. Create the control plane separately.
4. Register the existing database as the legacy tenant using a secret reference; do not copy its operational rows.
5. Deploy tenant-aware application code in a mode that routes the existing installation only to the legacy tenant.
6. Run parity checks for sales totals, stock totals, batches, customers, users, shifts, settings and offline sync invariants.
7. Only after legacy routing is verified, enable new-pharmacy registration behind a server-side feature flag.
8. Create a synthetic test tenant and prove isolation before public signup.
9. Enable gradually with monitoring and a rollback switch that disables signup without deleting tenant data.

**Prohibited:** truncate/reset production, reseed the current database, bulk-copy existing pharmacy data into new tenants, run unreviewed migrations on production, or enable registration against the current legacy DB.

## 13. API contract (target)

- `POST /api/registration/requests` — validate and reserve a new pharmacy registration; accepts idempotency key.
- `GET /api/registration/requests/:id` — authenticated status polling using a one-time registration capability.
- `POST /api/registration/requests/:id/retry` — controlled retry of a failed/reconciled request.
- `POST /api/auth/login` — requires `pharmacy_code`, `email`, `password`.
- `POST /api/auth/logout` — revokes only the current tenant session.
- `GET /api/tenant/status` — returns safe public tenant status; never returns database metadata.
- Internal-only provisioning worker — creates DB, migrates, bootstraps, verifies and marks ready.

Public registration must not accept a database URL, database name, tenant ID, role, owner ID, branch ID, arbitrary settings key, or arbitrary SQL/schema version from the browser.

## 14. Security and abuse controls

- TLS for all app/provider/database connections.
- Secure, HttpOnly, SameSite cookies; tenant binding cryptographically protected.
- Password hashing using a reviewed memory-hard password KDF and upgrade strategy.
- Registration rate limits, email/phone verification and anti-automation controls.
- CSRF/origin validation on state-changing browser endpoints.
- Strict input schemas, maximum lengths, normalization and Unicode handling.
- Unique constraints for public code, slug, idempotency key and domain.
- Audit provisioning actions without recording secrets or passwords.
- Tenant-aware backup encryption and least-privilege restore identities.
- Alert on tenant-resolution failures, cross-tenant denial, provisioning retries and unexpected DB pool growth.
- Support impersonation must require an explicit platform support role, reason, time limit and audit trail; ordinary pharmacy owners cannot switch tenants.

## 15. Test and acceptance matrix

A release is blocked until all critical cases pass against at least two synthetic tenant databases.

| Test | Expected result |
|---|---|
| Register pharmacy A and B with different owners | Two distinct database resources and tenant IDs |
| Create A and B with same email | Allowed only if tenant-scoped identity policy permits; never cross-authenticates |
| A queries B product/customer/sale UUID | Not found / denied; no data returned |
| A changes tenant cookie or request tenant ID to B | Rejected; no pool switch |
| A uses B pharmacy code with A password | Authentication fails |
| Login without pharmacy code | Rejected with non-enumerating response |
| Provision request retried with same key | Same tenant/database; no duplicates |
| Two concurrent requests with same key | Exactly one tenant/database/owner |
| Failure after database creation | Tenant quarantined; no login; retry reconciles same resource |
| Failure during bootstrap | Transaction rolls back; tenant not ready |
| Tenant DB accidentally points to legacy DB | Provisioning verification fails closed |
| Legacy pharmacy signs in after rollout | Same users, stock, sales, settings and branches preserved |
| Tenant A sync envelope submitted while authenticated to B | Rejected before any write |
| Same browser switches A → B offline/online | No cached records or queued operations cross |
| Backup/restore tenant A | Restores A only; never overwrites B or legacy |
| Suspended tenant requests | Denied before tenant-owned data access |

Required automated checks:
- Unit tests for tenant resolver, signed tenant context and registry state machine.
- Integration tests for provisioning adapter with a disposable PostgreSQL provider/test harness.
- Database tests for empty-database guard and atomic bootstrap rollback.
- Playwright AR/EN registration and login flows.
- Cross-tenant API matrix covering reads, writes, exports, sync and media.
- Existing POS, FEFO, offline and permissions regression suites.

## 16. Delivery phases and gates

### Phase 0 — Baseline and infrastructure decision
- Confirm production DB provider and supported database-per-tenant provisioning API.
- Confirm control-plane DB hosting, secret manager, region and backup policy.
- Inventory all SQL call sites and background tasks.
- No production writes and no migration.

### Phase 1 — Control plane
- Create separate control-plane schema and access layer.
- Add tenant registry, idempotency, provisioning state machine and audit.
- Add provider adapter interface and a non-production adapter.
- Tests use disposable resources only.

### Phase 2 — Tenant-aware runtime
- Introduce trusted tenant resolution and per-tenant pool registry.
- Refactor DB access helpers and auth/session routing.
- Convert every tenant-owned route, job, sync and storage access.
- Keep new signup disabled.

### Phase 3 — Provisioning engine
- Create tenant database via verified provider adapter.
- Apply full schema migrations.
- Run atomic bootstrap and verification.
- Add retry/reconciliation and quarantine behavior.

### Phase 4 — Registration UX
- Build Arabic/English RTL/LTR registration wizard.
- Add pharmacy code to existing login.
- Add provisioning progress and retry screens.
- Auto-login and route owner to new tenant only after ready.

### Phase 5 — Legacy routing and proof
- Register current DB as the legacy tenant without moving business rows.
- Restore-test and run data parity checks.
- Run two-tenant isolation and full regression suites.
- Preview deployment, synthetic tenant smoke tests, then staged feature-flag rollout.

### Phase 6 — Production enablement
- Confirm provider quota, tenant DB capacity, connection limits and pool eviction.
- Confirm backup/restore and tenant deletion/retention policies.
- Enable public registration only after all critical acceptance tests pass.

## 17. Rollback and operational safety

- Before public enablement, feature flag off is the immediate rollback.
- A failed new tenant is quarantined; never route to it and never merge its data into another tenant.
- Application rollback must remain compatible with tenant schema versions; use expand/contract migrations.
- Never roll back by dropping a tenant database automatically.
- Existing legacy DB remains untouched by signup and isolated from new tenant provisioning.
- Tenant deletion is a separate, authenticated, audited retention workflow with export and recovery window.

## 18. Release proof record

Every implementation PR must record:
- base and candidate commit;
- affected services and routes;
- provider adapter and environment;
- migration list and schema compatibility;
- backup + restore evidence for legacy work;
- DB writes performed (or `DB_WRITE=NO`);
- tests run and exact outcomes;
- two-tenant isolation results;
- offline/sync isolation results;
- deployment commit and health result;
- rollback test and feature-flag state.

## 19. Current implementation status

As of this document's baseline:
- Existing single-database application: **source present**.
- Existing-shop login: **source present**.
- Dedicated tenant databases and control plane: **not implemented**.
- Provider database-provisioning adapter: **not implemented; provider not yet verified**.
- Tenant-aware query/pool resolution: **not implemented**.
- New-pharmacy production registration: **not implemented**.
- Legacy tenant routing: **not implemented**.
- Cross-tenant isolation tests: **not implemented**.

This document establishes the engineering target. It does not claim that a new pharmacy can be provisioned in production yet.
