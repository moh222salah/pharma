# pharma

Pharmacy POS and stock system for a multi-branch pharmacy: offline-first till, batch/expiry tracking, per-branch stock, shifts and cash closing, returns, receipts and reports.

Built for NDS. Honest coverage is tracked here and in `DECISIONS.md` / `CONTENT_NEEDS.md`.

## Stack

- Next.js (App Router) + TypeScript
- PostgreSQL (hosted), accessed through `pg`, SQL migrations in `db/migrations`
- Service worker + IndexedDB for the offline till
- Arabic (RTL) first, English second, EGP

## Docs

- `ARCHITECTURE.md` - system shape, offline and sync model
- `SECURITY.md` - auth, RBAC, sessions, audit
- `DECISIONS.md` - every default taken while building, with the reason
- `CONTENT_NEEDS.md` - facts that need the owner's real data (never invented)
- `CHANGELOG.md`
