# pharma

Pharmacy cashier (POS) and stock system for a business with several branches. The till keeps selling when the internet drops: sales are written on the device first and reach the server when the connection returns, without double counting and without losing a sale.

Arabic (RTL) first, English second, EGP. Live: **https://pharma-phi-three.vercel.app**

## What works

| Area | State |
| --- | --- |
| Login with server-side sessions, scrypt password hashing | Works |
| Till: search by name/barcode, cart, qty, discount, cash/card/wallet, change | Works |
| Offline sale: completed with the network off, queued on the device, synced on reconnect | Works, proven by `tests/offline.spec.ts` |
| Idempotent sync: the same sale pushed twice is stored once | Works (unique `client_id`) |
| Batch/lot + expiry per item, first-expiry-first-out at the till | Works |
| Near-expiry warnings, expiry report | Works |
| Returns and refunds, restocking the original batch | Works |
| Price per branch, stock per branch | Works |
| Shifts: opening cash, expected cash, counted cash, variance | Works |
| 80mm receipt layout and print | Works (browser print dialog) |
| Roles enforced on the server: owner / branch manager / cashier | Works |
| Audit log of who did what | Works |
| Reports: takings per branch, by payment method, best sellers, shifts, expiry, sync conflicts | Works |
| Arabic RTL + English switch | Works |
| Tax rate per product, editable | Works; the rate itself is the owner's to set (see `CONTENT_NEEDS.md`) |
| PWA install / offline app shell | Works after the first load |
| Server-side E2E coverage of every screen | Not yet: one E2E spec covers the offline sale path |
| Unit tests | Not yet |
| Transfers between branches | Not built |
| Supplier purchase orders / invoicing | Not built |
| Barcode scanner hardware integration | Not built (keyboard-wedge scanners work through the search field) |
| Thermal printer driver (ESC/POS direct) | Not built; printing goes through the browser |

## Stack

Next.js 15 (App Router) + TypeScript, PostgreSQL through `pg` with plain SQL migrations, service worker + IndexedDB for the offline till, Tailwind for the interface.

## Run locally

```bash
npm install
cp .env.example .env.local     # DATABASE_URL, SESSION_SECRET
npm run db:migrate
SEED_OWNER_EMAIL=you@example.com SEED_OWNER_PASSWORD='a-long-password' npm run db:seed
npm run dev
```

## Prove the offline path

```bash
PW_BASE_URL=https://pharma-phi-three.vercel.app E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
```

The spec logs in, opens the till, disables the network, reloads the page (it still opens), completes a sale, reconnects, and then asserts that exactly one sale with `created_offline` exists on the server.

## Docs

`ARCHITECTURE.md`, `SECURITY.md`, `DECISIONS.md`, `CONTENT_NEEDS.md`, `CHANGELOG.md`.
