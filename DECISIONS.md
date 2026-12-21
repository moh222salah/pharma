# Decisions

Defaults taken while building, each reversible with one word from the owner.

1. **One database, separate database per app.** The app got its own `pharma` database on the hosted Postgres instance already used by the account, rather than a new provider account. Reason: no new billing surface, data still isolated per app.
2. **Owner has no fixed branch.** The owner sees all branches; the till falls back to the first active branch when the owner opens it, and can be pointed at any branch through `?branch_id`.
3. **Stock conflicts never block a sale.** If the server's stock is lower than what an offline device sold, the sale is stored and the difference is logged in `sync_conflicts`. Reason: the medicine left the shelf; the record must match reality.
4. **Client-side prices are stored as charged.** If the device price differs from the server price, the charged amount is kept and the difference is logged. Reason: the customer paid that amount.
5. **Tax is per product, default 0%.** No VAT rule is assumed for pharmacies (see `CONTENT_NEEDS.md`). `settings.vat_default` exists but is not applied to existing products.
6. **Returns are owner/manager only.** A cashier can sell but not refund. Reason: refunds are the usual fraud path; the owner can relax this.
7. **Return restocks the original batch** rather than creating a new one, so expiry tracking stays honest.
8. **Shift expected cash = opening cash + cash payments** in that shift. Refunds are reported separately; they are not netted out of the drawer expectation because they are recorded per branch, not per shift.
9. **Receipt printing goes through the browser print dialog** with an 80mm stylesheet. No direct ESC/POS driver yet.
10. **Session lifetime 12 hours**, one shift. No refresh tokens.
11. **`/[locale]` routes, Arabic default.** `/` redirects to `/ar` through middleware; both locales are pre-rendered per route.
12. **Demo data is labelled.** Seed data uses clearly demo product names, a demo supplier and a receipt header that says "بيانات عرض".
13. **Deploys are manual** (`vercel deploy --prod`), not git auto-deploy, so a push does not ship to production.
14. **Every screen is guarded on the server**, not only hidden in the navigation: a role without the permission is redirected to the daily screen (`src/lib/guard.ts`). Verified with a cashier account against the live deployment.
15. **An automated check account exists**: `cashier.test@pharma.local` (role cashier, branch 1) is used by `tests/offline.spec.ts`. Its password is not in the repository. Deactivate it when it is no longer useful.
16. **Hosting**: the app runs on the account's existing Vercel project space and a dedicated `pharma` database on the hosted Postgres instance already used there. Deploys are manual (`vercel deploy --prod`), so a push does not ship to production.
