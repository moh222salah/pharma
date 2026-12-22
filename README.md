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
| Branch transfers: send, receive with per-line quantities, discrepancy recorded, stock moves only on receipt | Works, proven in `tests/ops.spec.ts` |
| Suppliers and purchase orders, receiving against the order (each line produces a batch and a movement) | Works, proven in `tests/ops.spec.ts` |
| ESC/POS receipt jobs: receipt rasterised in the browser (Arabic shaped correctly), queued on the server, sent over USB or handed to a local bridge, reprint logged with a reason | Works, bytes and flow proven in `tests/ops.spec.ts` |
| Arabic RTL + English switch | Works |
| Tax rate per product, editable | Works; the rate itself is the owner's to set (see `CONTENT_NEEDS.md`) |
| PWA install / offline app shell | Works after the first load |
| Server-side E2E coverage of every screen | Partial: two specs cover the offline sale, transfers, purchases and the print queue. The remaining screens are only checked by loading them |
| Direct ESC/POS delivery to a physical printer without a bridge | Not built: bytes are produced and queued, delivery is WebUSB or a local agent polling the queue |
| Shift opening and closing while offline | Implemented in POS local queue; server applies shift.open/shift.close idempotently on reconnect (E2E verification pending) |
| Offline sync queue with per-device sequence, signatures and backoff schedule (plan §5) | Partial: per-device sequence + idempotent server inbox; signing, exponential backoff, and full operation coverage remain pending |
| Local durable operation envelope with device identity and sequence | Implemented in IndexedDB v2 with transactional per-device sequencing |
| Idempotent server sync for shift open/close | Implemented: authenticated endpoint, durable idempotency, shift operations applied transactionally; other operation types remain receipt-only |
| Unit tests | Not yet |
| Transfers between branches | Not built |
| Supplier purchase orders / invoicing | Not built |
| Barcode scanner hardware integration | Not built (keyboard-wedge scanners work through the search field) |
| Thermal printer driver (ESC/POS direct) | Not built; printing goes through the browser |

## Egyptian pharmacy reference catalogue

The Egyptian catalogue workspace is available to owner and branch-manager roles at /ar/catalog or /en/catalog after applying migrations and importing the reference dataset.

- Apply migrations: npm run db:migrate
- Import the pinned 27,617-record CC BY 4.0 reference dataset: npm run catalog:import
- Search Arabic/English product names, active ingredients, manufacturers, categories and barcodes.
- Reference records are not EDA-verified. Importing one creates a disabled product with no branch price, stock or batch.
- Verify the exact product/pack and its EDA registration and dispensing classification before activation. Enter current supplier price and receive real batch/expiry data through the existing purchase workflow.
- Dataset prices and uses are not used as live price or clinical advice.

Research and provenance: docs/EGYPT_PHARMACY_CATALOG_REPORT.md

## Premium interface refresh

The active UI refresh branch introduces a cohesive design system across the existing application screens:

- Responsive workspace shell with a compact mobile quick-navigation bar and role-filtered navigation.
- Premium pharmacy palette, refined cards, page headers, KPI tiles, forms, tables, empty states, focus states, and subtle motion.
- Arabic RTL and English LTR layout support, plus persisted light/dark theme preference.
- Reduced-motion support and touch-friendly controls.
- Existing page routes, business flows, role visibility, and data access are retained; this is a presentation-layer update, not a replacement for unfinished business workflows.

Visual verification on desktop/mobile browsers and accessibility review remain required before release.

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

## Prove it

```bash
PW_BASE_URL=https://pharma-phi-three.vercel.app E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
```

- `tests/offline.spec.ts` — network off, till still opens and sells, sale lands on the server once.
- `tests/ops.spec.ts` — a transfer moves a batch between branches and appears on the destination; a purchase order receives into a new batch with its expiry; a receipt is queued as ESC/POS (header, raster command and cut verified in the bytes), acknowledged, and a reprint is logged with its reason in the audit trail.

The spec logs in, opens the till, disables the network, reloads the page (it still opens), completes a sale, reconnects, and then asserts that exactly one sale with `created_offline` exists on the server.

## Docs

`ARCHITECTURE.md`, `SECURITY.md`, `DECISIONS.md`, `CONTENT_NEEDS.md`, `CHANGELOG.md`.
