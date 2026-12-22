<!--
  PHARMA — Premium Pharmacy Operations Platform
  Documentation language: English
  Product interface: Arabic (RTL) + English (LTR)
-->

<div align="center">

  <h1>PHARMA</h1>
  <p><strong>One intelligent workspace for modern pharmacy operations.</strong></p>
  <p>Point of Sale · Inventory · Multi-Branch Operations · Offline Continuity · Reporting</p>

  <p>
    <a href="https://pharma-phi-three.vercel.app/">
      <img src="https://img.shields.io/badge/Live%20Application-Open%20Pharma-0A2342?style=for-the-badge&logo=vercel&logoColor=white" alt="Open live application">
    </a>
    <a href="https://github.com/moh222salah/pharma">
      <img src="https://img.shields.io/badge/Source-GitHub-111827?style=for-the-badge&logo=github&logoColor=white" alt="GitHub repository">
    </a>
    <img src="https://img.shields.io/badge/Interface-Arabic%20%2B%20English-164E8F?style=for-the-badge" alt="Arabic and English">
    <img src="https://img.shields.io/badge/Currency-EGP-D4AF37?style=for-the-badge" alt="Egyptian pound">
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs" alt="Next.js 15">
    <img src="https://img.shields.io/badge/React-19-149ECA?logo=react" alt="React 19">
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript" alt="TypeScript">
    <img src="https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql" alt="PostgreSQL">
    <img src="https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright" alt="Playwright">
    <img src="https://img.shields.io/badge/PWA-Offline%20Capable-5A0FC8" alt="Progressive web app">
  </p>

  <p><em>Designed for the pace of Egyptian pharmacies, with a foundation built for reliable, multi-branch operations.</em></p>

</div>

---

## Product vision

PHARMA is a bilingual pharmacy management platform focused on the operational realities of pharmacies in Egypt. It brings checkout, stock control, batches and expiry, purchasing, branch transfers, staff permissions, cash shifts, returns, receipts and business reporting into one workspace.

The product is designed around three priorities:

- **Operational continuity:** the point of sale can continue recording sales when the internet connection is unavailable.
- **Stock accountability:** inventory movements are traceable across batches, branches, purchases, returns and transfers.
- **Clear business control:** role-based access, audit history and branch-aware reports help owners and managers understand what is happening.

> **Product language policy:** this README is written in English. The application itself supports both Arabic (RTL) and English (LTR).

## Explore the platform

| Workspace | What it is for |
| --- | --- |
| Dashboard & daily operations | A central view of pharmacy activity and operational indicators. |
| Point of Sale (POS) | Product lookup, cart management, discounts, payment capture and receipt handling. |
| Product catalogue | Product identity and pharmacy product metadata, including generic name, manufacturer and classification. |
| Inventory & batches | Branch stock, batch numbers, expiry dates and stock movements. |
| Purchases & suppliers | Purchase orders and receiving stock into traceable batches. |
| Branch transfers | Dispatch stock from one branch and confirm received quantities at the destination. |
| Returns & refunds | Process returns against original sales and restock the original batch where applicable. |
| Cash shifts | Opening cash, expected cash, counted cash and variance tracking. |
| Reports | Branch takings, payment methods, best sellers, shifts, expiry and synchronization conflicts. |
| Users & permissions | Owner, branch manager and cashier access, enforced on the server. |
| Audit trail | A record of important user and operational actions. |
| Receipt operations | Browser printing, ESC/POS job queue, acknowledgement and reason-tracked reprints. |
| Egyptian reference catalogue | Searchable reference records for Egyptian pharmacy products, subject to verification before activation. |

## Operational capabilities

### Offline-first point of sale

The till is built to keep working through an unstable connection:

1. The application downloads a branch-aware product, price, stock and settings snapshot.
2. The till stores its working data in IndexedDB.
3. A completed offline sale is written to the local outbox before synchronization is attempted.
4. When connectivity returns, queued operations are sent to the server.
5. Each sale carries a unique client identifier. Server-side idempotency prevents a retry from creating a duplicate sale.
6. Stock differences discovered during synchronization are recorded as conflicts instead of being silently hidden.

The service worker caches the application shell and till resources after the first successful load. Offline capability does not mean every management screen or every operation is available without a connection.

### Inventory integrity

- Stock is tracked by branch and batch.
- Batch number and expiry are captured when stock is received.
- Sale allocation follows nearest-expiry-first logic.
- Returns can restock the original batch.
- Transfers record dispatch and receipt separately.
- Receiving discrepancies are retained for review.
- Stock movements provide an operational trail for quantity changes.

### Purchasing and branch operations

- Purchase orders can be received against ordered lines.
- Receiving a purchase line requires batch and expiry details.
- Each received line creates its corresponding batch and stock movement.
- Branch transfers support line-level received quantities and discrepancy recording.
- Stock is added to the destination branch when receipt is confirmed.

### Receipts and printing

- Receipt layout supports 80 mm thermal paper.
- Receipt content is rendered by the browser and converted to ESC/POS raster data.
- Authorized WebUSB delivery is supported where the browser and device permit it.
- Print jobs can also be queued for a local bridge or queue workflow.
- Reprints require a reason and are recorded in the audit trail.
- Direct printer delivery without WebUSB or a local bridge is not currently provided.

## Bilingual experience

PHARMA is intended to serve teams that work in Arabic and English.

| Experience | Arabic | English |
| --- | --- | --- |
| Interface language | RTL | LTR |
| Product and operational workflows | Supported UI direction | Supported UI direction |
| Currency | EGP | EGP |
| Theme | Light / Dark | Light / Dark |

The active interface refresh focuses on a consistent visual system, responsive layouts, clear information hierarchy, touch-friendly controls and reduced-motion support. A design refresh does not imply that unfinished business workflows have been implemented.

## Egyptian pharmacy catalogue

The catalogue workspace is available at:

- Arabic: `/[locale]/catalog` with `ar`
- English: `/[locale]/catalog` with `en`

It supports searching reference records by Arabic or English product name, active ingredient, manufacturer, category and barcode.

### Data sources and verification

The reference import uses a pinned third-party dataset:

- Dataset: [mahmoudfalous/eg-drugs](https://github.com/mahmoudfalous/eg-drugs)
- License stated by the dataset repository: [CC BY 4.0](https://github.com/mahmoudfalous/eg-drugs/blob/main/LICENSE-DATA)
- Pinned revision: `64660b26950a13289d43107a42e4b075bbb73be5`
- Research and data-quality report: [Egyptian Pharmacy Catalogue Report](docs/EGYPT_PHARMACY_CATALOG_REPORT.md)

**Important regulatory distinction:** this third-party dataset is a reference catalogue, not an official Egyptian Drug Authority (EDA) registration feed. It does not establish current registration, OTC/prescription status, availability, clinical suitability or current selling price.

Imported catalogue records are created as disabled and unverified products. They do not receive a branch selling price, stock quantity or batch automatically. An authorized pharmacy professional must verify the exact product and pack against the relevant EDA information, confirm its dispensing classification, enter the current commercial price and receive real stock with batch and expiry details before activation.

Official reference:

- [Egyptian Drug Authority — Egyptian Drug Database (EDDB)](https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx)
- [EDA publications and periodic lists](https://www.edaegypt.gov.eg/en/publications-reports-and-eda-in-numbers/eda-publications/periodic-lists/periodic-lists-of-the-central-administration-for-pharmaceutical-care/)

## Egyptian pharmaceutical system guide

A practical Arabic engineering guide explaining Egypt's pharmaceutical ecosystem, medicine lifecycle, regulatory references, pharmacy workflows, database design, APIs, compliance controls and phased implementation roadmap.

- **Arabic:** [الدليل الهندسي العملي لمنظومة الأدوية في مصر](docs/EGYPT_PHARMACEUTICAL_SYSTEM_REPORT_AR.md)
- **English:** [A Practical Engineering Guide to Egypt's Pharmaceutical System](docs/EGYPT_PHARMACEUTICAL_SYSTEM_REPORT_EN.md)
- **Catalogue research:** [Egyptian Pharmacy Market Catalogue — Research & Data Audit](docs/EGYPT_PHARMACY_CATALOG_REPORT.md)

---

## Architecture

PHARMA is a single Next.js application. Management screens are rendered on the server, while the point of sale uses client-side storage to support offline transactions.

```mermaid
flowchart LR
    subgraph Device["Pharmacy device"]
        UI["Bilingual web application"]
        POS["POS"]
        IDB[("IndexedDB")]
        SW["Service worker"]
        UI --> POS
        POS <--> IDB
        SW -. caches app shell .-> UI
    end

    subgraph Server["Application server"]
        APP["Next.js App Router"]
        AUTH["Session and RBAC"]
        API["Application API"]
        SYNC["Idempotent sync"]
        APP --> AUTH
        APP --> API
        API --> SYNC
    end

    DB[("PostgreSQL")]
    POS -->|"Online requests / queued sync"| APP
    SYNC <--> DB
```

### Technology stack

| Layer | Technology |
| --- | --- |
| Application framework | Next.js 15 App Router |
| UI | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 3 |
| Database | PostgreSQL |
| Database access | `pg` |
| Schema changes | Versioned SQL migrations |
| Offline persistence | IndexedDB via `idb` |
| Offline application shell | Service worker / PWA |
| End-to-end tests | Playwright |
| Receipt encoding | Browser canvas and ESC/POS raster commands |

## Security model

Security controls currently documented in the application include:

- Scrypt password hashing with per-user random salts.
- Server-side sessions stored as hashes and delivered through secure, HTTP-only cookies in production.
- Server-side role and permission checks.
- Branch scope checks on records accessed by branch-limited users.
- Login attempt throttling.
- Parameterized SQL queries and request input validation.
- Security response headers.
- Audit events for important authentication and operational actions.
- Environment-based secrets; credentials are not committed to the repository.

### Roles

| Role | Scope |
| --- | --- |
| Owner | Organization-wide administration and control. |
| Branch manager | Management access limited to the assigned branch, subject to the permission matrix. |
| Cashier | Point-of-sale and permitted shift operations. |

See [SECURITY.md](SECURITY.md) for implementation details and known security gaps. The current documented gaps include the absence of two-factor authentication, a dedicated CSRF token, globally shared rate limiting and database-enforced immutability for the audit log. Do not treat this list as a substitute for a security review.

## Getting started

### Requirements

- Node.js compatible with the project toolchain.
- npm.
- A PostgreSQL database.
- A strong session secret.
- A modern browser. Offline behavior is available after the application shell has been loaded successfully once.

### Installation

```bash
git clone https://github.com/moh222salah/pharma.git
cd pharma
npm install
```

Create a local environment file:

```bash
cp .env.example .env.local
```

Set the required values in `.env.local`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
SESSION_SECRET=REPLACE_WITH_A_LONG_RANDOM_SECRET
```

Apply database migrations, create the initial owner account and start the development server:

```bash
npm run db:migrate
SEED_OWNER_EMAIL=owner@example.com SEED_OWNER_PASSWORD='REPLACE_WITH_A_STRONG_PASSWORD' npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> Use a dedicated development database. Never run seed or migration commands against a production database unless the deployment procedure, backup and authorization have been confirmed.

### Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production server locally. |
| `npm run typecheck` | Run the TypeScript compiler without emitting files. |
| `npm run db:migrate` | Apply pending SQL migrations. |
| `npm run db:seed` | Create the initial owner and seed data. |
| `npm run test:e2e` | Run Playwright end-to-end tests. |
| `npm run catalog:import` | Import the pinned Egyptian reference catalogue. |

### Import the Egyptian reference catalogue

After configuring a database and applying migrations:

```bash
npm run db:migrate
npm run catalog:import
```

The import is designed to be repeatable and records its source provenance. Review the catalogue report and verify products before enabling them for sale.

## Quality assurance

The repository includes Playwright end-to-end coverage for critical operational flows.

| Test file | Covered behavior |
| --- | --- |
| `tests/offline.spec.ts` | The till opens after network loss, completes an offline sale, reconnects and verifies that the sale is stored exactly once. |
| `tests/ops.spec.ts` | Branch transfer receipt, purchase order receiving into a batch, ESC/POS job content, acknowledgement and reason-tracked reprint audit event. |

Run the test suite with:

```bash
npm run test:e2e
```

For an environment-specific test run:

```bash
PW_BASE_URL=http://localhost:3000 E2E_EMAIL=owner@example.com E2E_PASSWORD='YOUR_TEST_PASSWORD' npm run test:e2e
```

**Verification status:** these test specifications cover the flows listed above. They do not establish that every screen, device, browser, printer or production environment has been tested. Unit-test coverage is not yet established, and additional E2E coverage remains necessary for the rest of the application.

## Current implementation boundaries

The following distinctions are important when planning releases:

| Area | Current position |
| --- | --- |
| Core POS and offline sale queue | Implemented; critical offline flow has an E2E specification. |
| Idempotent sale synchronization | Implemented for sales using a unique client identifier. |
| Batch and expiry handling | Implemented in stock receiving and sale allocation workflows. |
| Returns and refunds | Implemented with original-batch restocking behavior. |
| Branch transfers | Implemented; receipt and discrepancy flow has E2E coverage. |
| Supplier purchase orders | Implemented; receiving flow has E2E coverage. |
| ESC/POS receipt jobs | Queue and encoding flow implemented; delivery depends on WebUSB or a local bridge. |
| Offline shift operations | Implemented in the local queue and server operation handling; end-to-end verification remains pending. |
| Full offline operation coverage | Partial; not every management operation is supported offline. |
| Hardware barcode scanners | Keyboard-wedge scanners can use the search field; dedicated hardware integration is not implemented. |
| Direct printer delivery without a bridge | Not implemented. |
| Unit tests | Not yet established. |
| Full visual, accessibility and cross-device release verification | Still required. |

## Project documentation

| Document | Description |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | Application structure, offline model, data model and operational flows. |
| [Security](SECURITY.md) | Authentication, authorization, security controls and known gaps. |
| [Decisions](DECISIONS.md) | Recorded technical decisions. |
| [Content requirements](CONTENT_NEEDS.md) | Business content and configuration still requiring owner input. |
| [Changelog](CHANGELOG.md) | Chronological implementation notes. |
| [Egyptian catalogue research](docs/EGYPT_PHARMACY_CATALOG_REPORT.md) | Dataset provenance, audit, categories and regulatory cautions. |

## Roadmap

The platform should continue evolving through verified, release-sized improvements:

- Complete the bilingual experience across every workflow, including forms, validation, reports, print layouts and empty/error states.
- Expand E2E coverage across roles, branches, purchasing, stock, returns, reports and shift operations.
- Strengthen offline synchronization with durable operation coverage, retry/backoff behavior and conflict resolution.
- Complete responsive and accessibility verification on real mobile and desktop devices.
- Improve catalogue governance with product-pack verification, EDA references and controlled activation.
- Add operational observability, backup/restore drills and production release checks.
- Extend device integrations only with explicit compatibility and security testing.

Roadmap items are targets, not claims that the functionality is already shipped.

## Contributing

1. Create a focused branch for each change.
2. Preserve existing business rules and data integrity.
3. Add or update tests for every changed operational flow.
4. Run type checking, relevant E2E tests and a production build.
5. Document migrations, configuration changes, limitations and rollback steps.
6. Do not commit secrets, customer data or production database exports.

## License and data attribution

The repository's application license and the imported reference dataset license are separate matters. The Egyptian reference dataset identifies itself as **CC BY 4.0**; retain the required attribution and review its license before redistributing derived catalogue data. Do not assume that the dataset license also licenses this application's source code.

---

<div align="center">

  <strong>PHARMA</strong><br>
  <sub>Reliable pharmacy operations. Clear inventory. Better control.</sub><br><br>
  <a href="https://pharma-phi-three.vercel.app/">Open the application</a>
  ·
  <a href="https://github.com/moh222salah/pharma/issues">Report an issue</a>

</div>
