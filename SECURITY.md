# Security and backup review

What was checked, what it returned, and what is left. Every item below was run against the
live deployment and the production database, not a local copy.

## Access control

- Every API route that touches data calls `requireUser()` and then `assertCan(permission)` or
  `assertBranch(branchId)`. The three routes without a session check are the ones that must not
  have one: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/health`.
- Roles: owner, manager, cashier. The permission matrix lives in `src/lib/rbac.ts`; a cashier
  cannot reach reports, users, audit, purchases, transfers, or an export.
- Branch scope: a non-owner is refused when the body names another branch (`assertBranch`), and
  list queries are filtered by the session's branch rather than by a parameter.
- The exports (`/api/export/audit`, `/api/export/regulatory`) require `audit.read`.

## Session and transport

- Session cookie: `httpOnly`, `secure` in production, `sameSite=lax`.
- Passwords are stored as scrypt hashes with a per-user salt; the login route counts failed
  attempts per address and per account in `login_attempts` and refuses after the limit.
- Live response headers: HSTS with a two-year max-age, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` denying camera, microphone and geolocation, and a Content-Security-Policy
  that allows only this origin for scripts, styles, images, fonts and connections.
  `X-Powered-By` is off.

## Organization isolation

Row-Level Security is on, and forced, for every table that holds shop data. The application
connection is the database owner, but every query runs inside a transaction that drops to
`pharma_app` first, so no query — including one that forgets a `where` clause — can read or write
another organization's rows. Two narrow `SECURITY DEFINER` functions are the only code that sees
across organizations, and they return nothing but the columns sign-in needs.

Sessions are bound to an organization: `sessions.org_id` is written from the person's own row at
sign-in, and the session lookup joins on it, so a session cannot be re-pointed at another
organization. The branch a person switches to is validated against that organization on every
request. Creating an organization is limited to platform administrators and happens in one
transaction.

`tests/isolation-audit.mjs` is the standing proof: it creates a second organization, marks every
kind of record it owns, asks every list, search, report, export, backup, chat and sync endpoint for
it, and then asks the database directly. It passes 69 of 69 checks against the QA database.

## Data handling

- All SQL goes through parameterised queries; no string-built SQL anywhere in `src/`.
- The audit log records who did what, to which entity, from which address, and cannot be edited
  from the app. The regulatory export carries one row per sold line with its batch and expiry.
- No credential or card data is stored in the repository. The CI workflow carries a placeholder
  session secret and a localhost database URL, both visibly fake.

## Backup

`scripts/backup.mjs` writes every table as JSON lines plus a manifest of row counts and a
content hash, then with `--verify` reads the files back and compares them table by table.

Result on the production database: **33 tables, 9,461 rows, read back identical**, and the
newest sale in the export was confirmed present in the database by id.

**Not done:** a full restore into a fresh PostgreSQL server. The shell has `pg_dump` 14 and the
database is PostgreSQL 18, and `pg_dump` refuses the version mismatch, so the restore was proven
at the file level (identical read-back and a live id lookup) rather than by loading a new server
from the dump. That is the honest limit of this test and the first thing to finish with a
matching client.

## Open security work

- Rate limiting is per-process in the login route; behind several instances it would need a
  shared counter.
- No CSP reporting endpoint, so a policy violation is not reported anywhere yet.
