<!-- PHARMA | English documentation | Bilingual Arabic RTL + English LTR application -->

<div align="center">

# PHARMA

### A modern operating platform for pharmacy businesses

**Point of Sale · Inventory · Multi-Branch Operations · Offline Continuity · Business Intelligence**

[![Live Application](https://img.shields.io/badge/LIVE-OPEN%20PHARMA-0A2342?style=for-the-badge&logo=vercel&logoColor=white)](https://pharma-phi-three.vercel.app/)
[![GitHub](https://img.shields.io/badge/SOURCE-GITHUB-111827?style=for-the-badge&logo=github)](https://github.com/moh222salah/pharma)
![Languages](https://img.shields.io/badge/APP%20LANGUAGES-Arabic%20%2B%20English-164E8F?style=for-the-badge)
![Currency](https://img.shields.io/badge/CURRENCY-EGP-D4AF37?style=for-the-badge)

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright)

*Built for the realities of Egyptian pharmacy operations, with a foundation for dependable multi-branch growth.*

</div>


<div align="center">
  <img src="docs/hero.svg" alt="Pharma — multi-branch pharmacy point of sale and stock" width="100%">
</div>

---

## Product overview

PHARMA is a bilingual pharmacy management platform that brings essential pharmacy workflows into one connected workspace. It is designed to help pharmacy owners, branch managers and cashiers manage sales, products, inventory, batches, expiry dates, purchasing, transfers, shifts, returns and operational reporting.

The product is guided by three principles:

- **Keep the pharmacy moving.** The point of sale can record transactions locally when connectivity is interrupted and synchronize them when the connection returns.
- **Make every stock movement traceable.** Batches, expiry dates, receiving, returns and branch transfers are represented as operational records.
- **Give teams clear control.** Server-enforced permissions, branch scope and audit events support accountable day-to-day operations.

> This README is written entirely in English. The application is designed to support both Arabic (RTL) and English (LTR).

## Screens

Real screens from the running system, Arabic and English, desktop and phone. Nothing here is a mockup.

<div align="center">
  <img src="docs/screens/today-ar-1440.png" alt="اليوم — the day at a glance, Arabic, 1440" width="880">
  <br>
  <sub><b>اليوم</b> — takings, cash, cards, wallet and credit, sales by hour, and the latest invoices with their real serials.</sub>
</div>

<br>

<div align="center">
  <img src="docs/screens/pos-en-1440.png" alt="Till, English, 1440" width="880">
  <br>
  <sub><b>Till</b> — search by name or barcode, category tabs, stock on the tile, a cart with batch pick, and cash, card, wallet or credit.</sub>
</div>

<br>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screens/today-ar-390-top.png" alt="اليوم on a phone" width="250"><br>
      <sub>اليوم on a phone</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screens/pos-ar-390.png" alt="The cart as a sheet on a phone" width="250"><br>
      <sub>The cart as a sheet, at 390</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screens/stock-ar-390.png" alt="المخزون on a phone" width="250"><br>
      <sub>المخزون, per branch</sub>
    </td>
  </tr>
</table>

<div align="center">
  <img src="docs/screens/reports-en-1440.png" alt="Reports, English, 1440" width="880">
  <br>
  <sub><b>Reports</b> — takings by branch and by payment method, refunds, stock value and the regulatory exports.</sub>
</div>

---

## Platform at a glance

| Workspace | Capabilities |
| --- | --- |
| Point of Sale | Product search by name or barcode, cart, quantities, discounts, cash/card/wallet payments, change and receipts. |
| Product management | Product records, generic names, manufacturers, categories, registration metadata and dispensing classification fields. |
| Inventory | Branch-level stock, batches, expiry dates, stock movements and expiry reporting. |
| Purchasing | Suppliers, purchase orders and receiving against ordered lines. |
| Branch transfers | Dispatch, receipt confirmation, line-level quantities and discrepancy records. |
| Returns | Refund workflows and restocking against the original batch. |
| Cash shifts | Opening cash, expected cash, counted cash and variance. |
| Reports | Branch takings, payment methods, best sellers, shifts, expiry and synchronization conflicts. |
| Users and access | Owner, branch manager and cashier roles with server-side authorization. |
| Audit trail | Traceable records of important user and operational actions. |
| Receipt operations | 80 mm browser printing, ESC/POS job queue, acknowledgement and reason-tracked reprints. |
| Egyptian reference catalogue | Searchable reference records; verification is required before products can be activated. |

## A closer look at core workflows

### 1. Offline-first checkout

The point of sale is designed for unreliable internet connections:

1. The till loads a branch-aware snapshot of products, prices, stock, tax settings and shift information.
2. The browser stores the working snapshot in IndexedDB.
3. A completed offline sale is persisted to the local outbox before a network request is attempted.
4. Queued sales are synchronized when connectivity returns.
5. Each sale has a unique client identifier. Server-side idempotency ensures that retrying the same sale does not create a duplicate.
6. Stock differences discovered during synchronization are recorded as conflicts for review.

The service worker caches the application shell and till resources after the first successful load. Offline support is not a claim that every management screen or every operation is available without a network connection.

### 2. Batch-aware inventory

- Stock is maintained per branch and batch.
- Receiving captures batch number and expiry date.
- Sale allocation follows nearest-expiry-first logic.
- Returns can restock the original batch.
- Transfers separate dispatch from destination receipt.
- Receiving discrepancies are recorded rather than silently overwritten.
- Stock movements provide an operational history of quantity changes.

### 3. Purchasing and branch transfers

Purchase orders can be received against ordered lines. Each received line creates a batch and a stock movement. Branch transfers record dispatch and destination receipt independently, with received quantities and discrepancies retained for review.

### 4. Receipts and thermal printing

Receipt content is rendered in the browser and converted to ESC/POS raster data. The workflow supports 80 mm layouts, authorized WebUSB delivery where available, and queued jobs for a local bridge workflow. Reprints require a reason and are recorded in the audit trail.

Direct printer delivery without WebUSB or a local bridge is not currently provided.

## Bilingual experience and interface design

The application is intended for teams working in both Arabic and English.

| Experience | Arabic | English |
| --- | --- | --- |
| Layout direction | RTL | LTR |
| Currency | EGP | EGP |
| Theme | Light / Dark | Light / Dark |
| Navigation and workflows | Localized interface | Localized interface |

The ongoing interface refresh uses a consistent visual language across navigation, dashboards, forms, tables, status indicators and operational screens. Responsive behavior, touch-friendly controls, accessibility and reduced-motion preferences are important release requirements. A visual refresh does not imply that an unfinished business workflow is complete.

## Egyptian pharmacy catalogue

The catalogue workspace is available at `/ar/catalog` and `/en/catalog` after the required database migration and reference-data import.

Search supports Arabic and English product names, active ingredients, manufacturers, categories and barcodes.

### Dataset provenance

The reference importer uses a pinned third-party dataset:

- **Dataset:** [mahmoudfalous/eg-drugs](https://github.com/mahmoudfalous/eg-drugs)
- **Dataset license:** [CC BY 4.0](https://github.com/mahmoudfalous/eg-drugs/blob/main/LICENSE-DATA)
- **Pinned revision:** `64660b26950a13289d43107a42e4b075bbb73be5`
- **Research report:** [Egyptian Pharmacy Catalogue Report](docs/EGYPT_PHARMACY_CATALOG_REPORT.md)

**Regulatory and dispensing safety:** this third-party dataset is a reference source, not an official Egyptian Drug Authority (EDA) registration feed. It does not prove current registration, legal dispensing status, OTC/prescription classification, current availability, clinical suitability or current selling price.

Imported records are created as disabled and unverified products. They receive no branch selling price, stock quantity or batch automatically. An authorized pharmacy professional must verify the exact product and pack against current EDA information, confirm its dispensing classification, enter the current commercial price and receive actual stock with batch and expiry details before activation.

Official references:

- [Egyptian Drug Authority — Egyptian Drug Database](https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx)
- [EDA periodic publications and lists](https://www.edaegypt.gov.eg/en/publications-reports-and-eda-in-numbers/eda-publications/periodic-lists/periodic-lists-of-the-central-administration-for-pharmaceutical-care/)

## Architecture

PHARMA is a single Next.js application. Management screens are rendered on the server, while the point of sale uses browser storage to support offline transactions.

```mermaid
flowchart LR
    subgraph Device["Pharmacy device"]
        UI["Bilingual web application"]
        POS["Point of Sale"]
        IDB[("IndexedDB outbox")]
        SW["Service worker"]
        UI --> POS
        POS <--> IDB
        SW -. caches app shell .-> UI
    end

    subgraph App["Next.js application"]
        AUTH["Session and permissions"]
        API["Application API"]
        SYNC["Idempotent synchronization"]
        AUTH --> API
        API --> SYNC
    end

    DB[("PostgreSQL")]
    POS -->|"Online requests / queued sync"| AUTH
    SYNC <--> DB
```

### Technology stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 15 App Router |
| UI | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 3 |
| Database | PostgreSQL |
| Database driver | `pg` |
| Schema management | Versioned SQL migrations |
| Offline persistence | IndexedDB with `idb` |
| Offline application shell | Service worker / PWA |
| End-to-end testing | Playwright |
| Receipt encoding | Browser canvas and ESC/POS raster commands |

## Security and access control

Current documented controls include:

- Scrypt password hashing with per-user random salts.
- Server-side sessions stored as hashes and secure, HTTP-only cookies in production.
- Server-side role and permission checks.
- Branch-scope checks for branch-limited users.
- Login attempt throttling.
- Parameterized SQL and request validation.
- Security response headers.
- Audit events for important authentication and operational actions.
- Environment-based secrets; credentials are not committed to the repository.

| Role | Intended scope |
| --- | --- |
| Owner | Organization-wide administration and control. |
| Branch manager | Management access limited to the assigned branch and permission matrix. |
| Cashier | Point-of-sale and permitted shift operations. |

See [SECURITY.md](SECURITY.md) for implementation details and known gaps. Documented gaps include no two-factor authentication, no dedicated CSRF token, per-instance rather than globally shared rate limiting, and no database-enforced immutability for the audit log. A security review is required before treating the platform as production-hardened.

## Getting started

### Prerequisites

- Node.js compatible with the project toolchain.
- npm.
- A PostgreSQL database.
- A strong session secret.
- A modern browser.

### 1. Clone and install

```bash
git clone https://github.com/moh222salah/pharma.git
cd pharma
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Set the required values in `.env.local`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
SESSION_SECRET=REPLACE_WITH_A_LONG_RANDOM_SECRET
```

### 3. Migrate, seed and run

```bash
npm run db:migrate
SEED_OWNER_EMAIL=owner@example.com SEED_OWNER_PASSWORD='REPLACE_WITH_A_STRONG_PASSWORD' npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> Use a dedicated development database. Do not run seed or migration commands against production unless the backup, release procedure and authorization have been confirmed.

### Useful commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production server locally. |
| `npm run typecheck` | Run TypeScript checks. |
| `npm run db:migrate` | Apply pending SQL migrations. |
| `npm run db:seed` | Create the initial owner and seed data. |
| `npm run test:e2e` | Run Playwright end-to-end tests. |
| `npm run catalog:import` | Import the pinned Egyptian reference catalogue. |

### Import the Egyptian reference catalogue

After configuring the database:

```bash
npm run db:migrate
npm run catalog:import
```

The importer is designed to be repeatable and records source provenance. Review the catalogue research report and verify every product before enabling it for sale.

## Quality assurance

The repository includes Playwright specifications for critical operational flows.

| Test | Coverage |
| --- | --- |
| `tests/offline.spec.ts` | The till remains available after network loss, completes an offline sale, reconnects and verifies that exactly one sale is stored on the server. |
| `tests/ops.spec.ts` | Branch transfer receipt, purchase receiving into a batch, ESC/POS job content, acknowledgement and reason-tracked reprint audit event. |

Run tests:

```bash
npm run test:e2e
```

For an environment-specific run:

```bash
PW_BASE_URL=http://localhost:3000 E2E_EMAIL=owner@example.com E2E_PASSWORD='YOUR_TEST_PASSWORD' npm run test:e2e
```

These specifications cover the listed flows only. They do not prove that every screen, browser, printer, device or production environment has been tested. Unit-test coverage and broader end-to-end coverage remain necessary.

## Implementation status and boundaries

| Capability | Current documented status |
| --- | --- |
| Core POS and offline sale queue | Implemented; critical offline flow has an E2E specification. |
| Idempotent sale synchronization | Implemented for sales using a unique client identifier. |
| Batch and expiry handling | Implemented in receiving and sale allocation workflows. |
| Returns and refunds | Implemented with original-batch restocking behavior. |
| Branch transfers | Implemented; receipt and discrepancy flow has E2E coverage. |
| Supplier purchase orders | Implemented; receiving flow has E2E coverage. |
| ESC/POS receipt jobs | Queue and encoding flow implemented; delivery depends on WebUSB or a local bridge. |
| Offline shift operations | Implemented in the local queue and server operation handling; E2E verification remains pending. |
| Complete offline operation coverage | Partial; not every management operation is supported offline. |
| Barcode scanner hardware | Keyboard-wedge scanners can use the search field; dedicated hardware integration is not implemented. |
| Direct printer delivery without a bridge | Not implemented. |
| Unit tests | Not yet established. |
| Full visual, accessibility and cross-device release verification | Still required. |

## Project documentation

| Document | Purpose |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | Application structure, offline model, data model and operational flows. |
| [Security](SECURITY.md) | Authentication, authorization, security controls and known gaps. |
| [Decisions](DECISIONS.md) | Recorded technical decisions. |
| [Content requirements](CONTENT_NEEDS.md) | Business content and configuration requiring owner input. |
| [Changelog](CHANGELOG.md) | Chronological implementation notes. |
| [Egyptian catalogue research](docs/EGYPT_PHARMACY_CATALOG_REPORT.md) | Dataset provenance, data audit, categories and regulatory cautions. |

## Roadmap

The next development priorities are:

- Complete bilingual localization across workflows, validation, reports, print layouts and error states.
- Expand E2E coverage across roles, branches, purchasing, stock, returns, reports and shift operations.
- Strengthen offline synchronization, retry behavior and conflict resolution.
- Complete responsive and accessibility verification on real mobile and desktop devices.
- Improve catalogue governance with product-pack verification and controlled activation.
- Add operational observability, backup/restore drills and production release checks.
- Extend hardware integrations only after compatibility and security testing.

Roadmap items are targets, not claims that the functionality has already shipped.

## Contributing

1. Create a focused branch for each change.
2. Preserve business rules and data integrity.
3. Add or update tests for changed operational flows.
4. Run type checking, relevant E2E tests and a production build.
5. Document migrations, configuration changes, limitations and rollback steps.
6. Never commit secrets, customer data or production database exports.

## License and data attribution

The application's source-code license and the imported reference dataset license are separate matters. The Egyptian reference dataset identifies itself as **CC BY 4.0**. Retain required attribution and review the dataset license before redistributing derived catalogue data. Do not assume that the dataset license also licenses this application.

---

<div align="center">

**PHARMA**  
*Reliable pharmacy operations. Clear inventory. Better control.*

[Open the application](https://pharma-phi-three.vercel.app/) · [Report an issue](https://github.com/moh222salah/pharma/issues)

</div>


## Winter seasonal reference catalogue — Egypt (December 2026)

A dated reference set is available in `data/winter-catalogue-2026-12.json`, covering cold/flu, cough and throat, nasal care, dry-skin and lip care, vitamins and minerals, supplements, clinical nutrition, baby winter care and medical devices. The set is sourced from the EDA June 2026 non-prescription list and public Egyptian pharmacy listings; it is not a complete national stock list or a live availability feed.

Generate the four-sheet import workbook with:

```bash
npm run catalog:winter:export
npm run test:catalog:winter
```

The workbook contains **inactive reference products only**. It intentionally has no branch prices, barcodes, batches, expiry dates or stock quantities. Use the catalogue import screen in dry-run mode first. A pharmacist/owner must verify the exact pack, EDA registration and dispensing status, then enter real branch prices and receive actual batches before activation. See [the source and safety notes](data/winter-catalogue-sources-2026-12.md).


> **Inventory safety:** the legacy `scripts/grow-catalogue.mjs` command is intentionally disabled. Its former behavior created synthetic 100-unit opening batches across non-test branches. Never treat generated quantities as real stock. Import verified product references separately, then receive actual supplier batches with batch number and expiry through the normal receiving workflow.


## Master pharmacy reference catalogue — Egypt (December 2026)

The master source file `data/master-catalogue-2026-12.json` combines the existing 396-row price-log snapshot, 224-row Egyptian medicine-directory snapshot, and 111-row winter set into **731 name-deduplicated reference records**. All rows remain inactive and have no selling prices or stock quantities.

Generate the full import workbook and validate the source data:

```bash
npm run catalog:master:export
npm run test:catalog:master
```

The workbook is designed for the existing catalogue import screen. It contains the full product list, while price, batch and branch sheets are empty. Import in dry-run mode first. Verify the EDA status, tax treatment and exact pack, then set real branch prices and receive actual batches before activation.
