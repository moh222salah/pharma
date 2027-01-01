# Multi-tenant isolation

Every institution this installation serves is an **organization**. A person belongs to exactly one,
a session is bound to it, and the database refuses to hand one organization's row to another. This
is not a filter in the screens: it is enforced by PostgreSQL, so a query that forgets its scope
returns nothing instead of everything.

## The four layers

| Layer | What it does | Where it lives |
| --- | --- | --- |
| Ownership | `organizations` is the tenant list. Every tenant table carries `org_id uuid not null default app_current_org()`. A write with no organization context cannot land anywhere. | `db/migrations/045_multi_tenant.sql` |
| Row-Level Security | `ENABLE` + `FORCE` on all 48 tenant tables, policy `org_id = app_current_org()`. The application runs every query as `pharma_app`, a role that owns nothing and may not bypass RLS. | same migration, section 6 |
| Referential containment | Every foreign key between tenant tables is composite on `(org_id, …)`. A sale in one organization cannot point at a product in another, even if the application is handed a foreign id. | same migration, section 4 |
| Per-organization identity | `users.email`, `products.sku`, `branches.code`, `settings.key`, `roles.key` and every document number are unique *inside* an organization. | same migration, section 3 |

## How a request is scoped

1. `getSessionUser()` resolves the session through `app_session(token_hash)`, one of only two
   `SECURITY DEFINER` functions in the schema. It returns the person **and their organization**, and
   it only returns a row when the session's organization matches the person's
   (`u.org_id = s.org_id`), so a session cannot be pointed at another organization.
2. The database layer (`src/lib/db.ts`) opens every query inside a transaction that first runs
   `set_config('role','pharma_app',true)` and `set_config('app.org_id', …)`. The organization is
   read from the request's own session cookie (`src/lib/tenant.ts`), memoized for 1.5 seconds so a
   screen's ten queries cost one lookup.
3. A request with no session gets an empty organization, which matches no row in any tenant table.

The transaction-scoped `SET LOCAL` form matters: on a pooled connection (Neon's pooler runs in
transaction mode) a session-level `SET` can be reset between transactions, which would silently
restore the owner's rights. `set_config(..., true)` dies with the transaction and cannot.

## The only doors that are not fenced

`src/lib/system-db.ts` holds the single owner-level connection. Every use is listed here:

| Use | Why it cannot be scoped |
| --- | --- |
| `app_login_users(email)` | Sign-in happens before any organization is known; one address may exist in more than one organization. |
| `app_session(token)` | A session token is what *determines* the organization. |
| Schema repair (`src/lib/schema-repair.ts`) | Additive DDL; no application role may run it. |
| Organization provisioning (`POST /api/organizations`) | Creates an organization, its owner, first branch and settings in one transaction. |
| Health (`/api/health`) | Must answer even when the tenant schema is not applied. |

`login_attempts` and `schema_migrations` are deliberately outside the tenant model: the first is the
sign-in throttle (it must see attempts that never reached an organization), the second is the
migration ledger. Neither carries shop content.

## Provisioning

`POST /api/organizations` — platform administrators only (`users.platform_admin`, held by the
account that owns the installation, not by every shop owner). One transaction creates the
organization, copies the roles and their permissions, creates the first branch, the owner account
and the shop settings, and returns the generated password once.

`GET /api/organizations` lists organizations with their branch and user counts.

## Migrating the existing shop

The migration is additive: no column is dropped and no row is deleted. The existing data becomes the
organization `11111111-1111-4111-8111-111111111111` (`slug: pharma`), and every existing row is
stamped with it by the column default. `scripts/mt-verify.mjs` prints the row count of every table
before and after, and `db/rollback/045_multi_tenant.down.sql` puts the schema back exactly as it
was.

## Proving it

`tests/isolation-audit.mjs` (run with `npm run test:isolation`) creates a second organization through
the product's own endpoint, puts a marker in every kind of record it owns, then signs in as the first
organization and asks every door for it — every list, search, report, export, backup, chat, sync and
the writes that name a record by id. A marker in any answer fails the run. It then asks the database
directly, as the same role the application uses: the other organization's rows are invisible,
writing into them is refused by the policy, and a record pointing at another organization's record is
refused by the key.

## Deploying this

The migration must be applied **before** the code is deployed: the application runs as `pharma_app`,
which the migration creates. `scripts/migrate.mjs` applies it; `/api/health` reports a missing
migration rather than pretending to be healthy.

## Hardening of 2027-01-02

- The migration is `045_multi_tenant.sql`; `044` belongs to the viewer role, which now works before
  or after it. A database that applied the isolation as `044_multi_tenant.sql` is recognized and not
  migrated twice.
- Rollback lives in `db/rollback/` so the migration runner can never pick it up. It runs in one
  transaction and refuses once a second organization exists.
- `app_login_users` and `app_session` are callable by the owner connection only.
- Sign-in checks the password before it names any organization.
- Browser storage (offline queue, held sales, chat outbox, device id) is separate per organization;
  the original shop keeps its old names, so unsent work is not lost.

## Known limit

The app connects as the database owner and drops to `pharma_app` inside each transaction. That
fences a query that forgets its scope. It does not fence injected SQL, which could run `reset role`.
Closing that needs two credentials: a login role without `BYPASSRLS` for requests, and the owner's
for migrations, sign-in and provisioning.
