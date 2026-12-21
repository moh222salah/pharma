# Security

- **Passwords**: scrypt (N=16384, r=8, p=1) with a per-user random salt; hashes are compared in constant time.
- **Sessions**: 32 random bytes, stored as a SHA-256 hash in `sessions`, sent as an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie with a 12-hour expiry — one cashier shift.
- **Authorization**: every API route resolves the session server-side and checks a permission matrix (`src/lib/rbac.ts`). A cashier cannot open products, users, reports or the audit log; a branch manager is limited to their own branch; only the owner manages users, prices and branches. Branch scope is re-checked on every record the request touches, not just on the route.
- **Login throttling**: 10 failed attempts per email per 15 minutes, counted in `login_attempts`.
- **Input validation**: every handler validates types, ranges and required fields; SQL is parameterized throughout.
- **Headers**: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- **Audit trail**: logins, sales, returns, shift open/close, product and user changes, stock receipts — actor, role, entity, summary, IP, time.
- **Secrets**: `DATABASE_URL` and `SESSION_SECRET` live in Vercel environment variables. No credential is committed; `.env*` is ignored.
- **Known gaps**: no CSRF token (the session cookie is `SameSite=Lax` and every mutation is JSON-only, which blocks simple cross-site form posts, but a token would be stronger); rate limiting is per instance, not global; no 2FA; the audit log is append-only by convention, not by database permission.
