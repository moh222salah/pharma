# A Practical Engineering Guide to Egypt’s Pharmaceutical System
## From Understanding the Medicine Lifecycle to Designing a Scalable Pharmacy Management Platform

**Prepared:** 22 December 2026  
**Project:** `moh222salah/pharma`  
**Audience:** Software engineers, system architects, product owners and pharmacy-technology teams  
**Purpose:** Explain the Egyptian pharmaceutical ecosystem in clear technical language and translate its real-world processes into software architecture, data models, workflows, controls and an implementation roadmap.

> **Scope and safety note:** This is an engineering and product-design guide, not legal advice, a clinical reference or authorization to dispense a medicine. Regulatory classifications, prescription requirements, controlled-drug procedures, prices and product eligibility must be verified against the latest applicable Egyptian Drug Authority (EDA) decisions and laws, and approved by the responsible pharmacist and qualified regulatory personnel before production use.

---

## Executive summary

A medicine is not simply a product with a name, price and quantity.

It has several distinct identities and lifecycle dimensions:

1. **Scientific identity:** active ingredient, strength and dosage form.
2. **Commercial identity:** brand, manufacturer, pack configuration and barcode.
3. **Regulatory identity:** registration records, marketing status, product type and dispensing restrictions.
4. **Supply identity:** supplier, purchase invoice, batch or lot, and—where applicable—unique pack serial number.
5. **Inventory identity:** branch, storage location, available quantity and stock condition.
6. **Transaction identity:** who received, transferred, sold, dispensed, returned, adjusted or recalled the product, when and why.

A scalable pharmacy platform must preserve these identities separately and connect them through traceable workflows. A flat products table and a single stock quantity cannot reliably represent the operational and regulatory reality of a pharmacy.

This guide explains the ecosystem, the medicine journey, pharmacy operations, data architecture, critical controls, external data sources, AI opportunities and a phased implementation strategy.

## 1. Map the Egyptian pharmaceutical ecosystem

The first architectural decision is to distinguish the organizations involved. They do not perform the same role and should not be represented as one generic entity in the software.

### 1.1 Egyptian Drug Authority (EDA)

The EDA is the national regulatory authority for pharmaceutical products and related regulated activities. Its responsibilities include regulatory oversight, product registration and evaluation, quality and safety controls, inspection and other regulatory functions.

For a pharmacy platform, EDA-related information is the primary regulatory reference where official records and decisions are available. Examples include product registration data, product type, official lists and regulatory notices.

Official website: https://www.edaegypt.gov.eg/  
Egyptian Drug Database (EDDB): https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx

### 1.2 Universal Health Insurance Authority and Unified Procurement Authority

The **Unified Procurement Authority (UPA)** is involved in unified procurement, supply and logistics for government healthcare entities. It is not the authority that registers medicines; that regulatory role belongs to the EDA.

Official website: https://upa.gov.eg/

The Ministry of Health and Population and public healthcare entities have their own service-delivery and operational responsibilities. A private community pharmacy system should not assume that public-sector procurement workflows are identical to private-sector wholesale purchasing.

Ministry of Health and Population: https://www.mohp.gov.eg/

### 1.3 Manufacturers and marketing authorization holders

Manufacturers produce pharmaceutical products. Marketing authorization holders or applicant companies may own or manage the regulatory product file and commercial authorization, depending on the product and arrangement.

A product may be locally manufactured or imported. The system should therefore distinguish:

- Manufacturer.
- Marketing authorization holder or applicant company.
- Importer, where applicable.
- Supplier or wholesaler that invoices the pharmacy.

These organizations may be different for the same product.

### 1.4 Wholesalers, distributors and warehouses

These organizations handle commercial supply and distribution. They receive products, store them, manage inventory and distribute them through authorized channels.

A pharmacy needs to know which supplier delivered a specific batch, which invoice covered it, how much was received, and whether any quantity was rejected or returned.

### 1.5 Community pharmacies

The pharmacy is the point where products are received, stored, sold or dispensed, returned and accounted for. It is also responsible for applying the professional and regulatory requirements relevant to its operations.

### 1.6 The system-design interpretation

| Ecosystem participant | Main responsibility | Software representation |
|---|---|---|
| EDA | Regulation, product records, oversight and official lists | Regulatory source, records and rule versions |
| UPA | Government procurement and supply functions | Separate public-procurement integration, if needed |
| Ministry and healthcare providers | Healthcare services and public facilities | External organizations or integrations |
| Manufacturer | Product manufacture | Manufacturer entity |
| Marketing authorization holder | Product regulatory/commercial file | Applicant or authorization-holder entity |
| Importer | Import-related supply role | Importer entity |
| Wholesaler/distributor | Commercial supply and distribution | Supplier entity and supplier accounts |
| Pharmacy | Receiving, stock, sale, dispensing and returns | Pharmacy, branch, inventory and POS modules |
| Patient/customer | Recipient of pharmacy service | Customer/patient record, subject to privacy controls |

**Architectural principle:** regulatory authority, manufacturer, applicant, importer, supplier and pharmacy are different roles. Do not collapse them into one `company` field.

## 2. Understand the medicine lifecycle

The following is a simplified conceptual flow. Exact regulatory steps vary by product type, route of supply and applicable decisions.

```mermaid
flowchart TD
    A[Product development and manufacture or import] --> B[Regulatory submission and evaluation]
    B --> C[Registration and applicable market authorization]
    C --> D[Applicable release and distribution requirements]
    D --> E[Wholesale storage and distribution]
    E --> F[Pharmacy receiving and inspection]
    F --> G[Storage and inventory control]
    G --> H[Sale or dispensing under applicable rules]
    H --> I[Patient or customer]
    I --> J[Returns, complaints or safety follow-up when applicable]
```

### 2.1 Product registration and regulatory records

A product file may contain information such as:

- Trade name and generic name.
- Active ingredient or ingredients.
- Strength and pharmaceutical form.
- Applicant or marketing authorization holder.
- Manufacturer and manufacturing site, where relevant.
- Registration number, type and dates.
- Product type and marketing status.
- Shelf life and storage requirements.
- Pack configurations and associated product information.
- Regulatory status and relevant attachments.

The EDA's Egyptian Drug Database supports searching by fields such as trade name, registration number, applicant/company and generic name. The EDA's published EDDB guidance describes the types of product details available through the search tool.

EDDB: https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx  
EDA EDDB search guide: https://edaegypt.gov.eg/media/ajqiccqc/np-ppma-18-mechanism-of-egyptian-drug-database-eddb-searching-tool.pdf

The existence of a public search page does **not** automatically mean that an unrestricted public API is available or that automated reuse is permitted. Confirm the access method, terms and permissions before implementing direct synchronization.

### 2.2 Registration status is not the same as sale readiness

Do not infer that a product is eligible for sale merely because its name exists in a catalogue or database.

Your platform should distinguish at least:

- Catalogue record exists.
- Regulatory record found.
- Regulatory details verified.
- Product status confirmed for the intended market and date.
- Pharmacy product record activated.
- Pack and barcode verified.
- Batch received and accepted.
- Batch available for sale or dispensing.

These are separate states, not one Boolean field.

### 2.3 Pricing is time-dependent data

Do not treat a price found in an old CSV, supplier spreadsheet or third-party catalogue as the current approved price.

A robust price record should include:

- Price type (official/reference, supplier purchase, pharmacy selling or other defined type).
- Amount and currency.
- Source and evidence.
- Effective-from date and, where applicable, effective-to date.
- Verification status.
- User or process that recorded the change.

Keep the regulatory or reference price separate from the actual purchase cost and the price applied at the point of sale. Apply current legal and commercial rules only after they have been verified for the product and transaction.

## 3. Understand the product categories in a pharmacy

A pharmacy sells more than human medicines. The word “product” is broader than “medicine”, and a retail category is not necessarily a regulatory classification.

| Operational group | Examples | Data the system may need |
|---|---|---|
| Human medicines | Tablets, capsules, syrups, injections | Active ingredients, strength, dosage form, registration and dispensing controls |
| OTC products | Products included in the applicable official OTC list | Verified OTC status and effective date |
| Prescription medicines | Products requiring a prescription under applicable rules | Prescription workflow and dispensing controls |
| Controlled or specially regulated products | Products subject to special schedules or controls | Restricted permissions, records and legally required procedures |
| Biological products | Applicable vaccines and biological preparations | Product-specific storage and handling requirements |
| Herbal products | Registered herbal preparations | Product type, registration and source evidence |
| Dietary supplements | Vitamins, minerals and other supplements | Regulatory product type, ingredients, pack and source |
| Cosmetics and personal care | Skin care, hair care, sunscreen and oral care | Product classification, size, manufacturer and barcode |
| Medical supplies and devices | Dressings, syringes and measuring devices | Device/product type, unit, specification and lot tracking when applicable |
| Baby and nutrition products | Baby care and nutrition products | Pack size, product attributes and applicable classification |
| Sports nutrition | Protein and other sports-nutrition products | Ingredients, pack, product type and verified source |

This is an **operational taxonomy**, not a legal classification list. The regulatory classification depends on the product's nature and official status, not merely on the shelf where it is sold.

### 3.1 Official EDA lists worth tracking

The EDA publishes periodic lists and reference materials, including examples such as:

- Egyptian OTC medicine lists.
- The National Egyptian Essential Medicines List.
- High-alert medication lists.
- Do Not Crush lists.
- Emergency and crash-cart medicine references.
- Other pharmaceutical product and active pharmaceutical ingredient references.

Official periodic lists:  
https://www.edaegypt.gov.eg/en/publications-reports-and-eda-in-numbers/eda-publications/periodic-lists/periodic-lists-of-the-central-administration-for-pharmaceutical-care/

A system should store each imported list as a versioned reference with its source, publication date, effective date if specified and retrieval date. Do not hard-code a classification as permanent truth.

## 4. Separate ingredient, brand, strength, pack and batch

This is one of the most important database-design concepts.

A medicine may have one active ingredient but multiple brands, strengths, dosage forms and pack sizes. The same product pack can arrive in multiple batches with different expiry dates.

### 4.1 The six identities

1. **Active ingredient:** the scientific ingredient or combination of ingredients.
2. **Brand/product:** the commercial product identity.
3. **Strength and dosage form:** for example, a defined strength in tablet, capsule, syrup or cream form.
4. **Pack:** the sellable configuration, such as a defined number of tablets or a particular bottle size.
5. **Batch/lot:** a production batch with a batch number and expiry date.
6. **Serialized pack:** an individual pack with a unique serial number when a traceability requirement applies.

Illustrative example only:

- Brand: `Product A`
- Active ingredient: `Ingredient X`
- Strength: `500 mg`
- Dosage form: `Tablet`
- Pack: `20 tablets`
- Batch: `LOT-2026-001`
- Expiry date: `2028-06-30`

The same pack can exist in two batches. Those batches may have different expiry dates, purchase costs or stock conditions. Therefore, do not store the pharmacy's only stock quantity on the product master record.

### 4.2 Barcode is not a batch number or serial number

Keep these concepts separate:

- **GTIN or trade-item identifier:** identifies a trade item or pack configuration under the applicable barcode standard.
- **Barcode representation:** the scannable encoding of an identifier.
- **Batch/lot number:** identifies a production batch.
- **Serial number:** identifies an individual serialized pack where applicable.

A barcode may identify a pack type without identifying the specific batch or individual physical pack.

### 4.3 Suggested conceptual model

```mermaid
erDiagram
    ACTIVE_INGREDIENTS ||--o{ PRODUCT_INGREDIENTS : included_in
    PRODUCTS ||--o{ PRODUCT_INGREDIENTS : contains
    MANUFACTURERS ||--o{ PRODUCTS : manufactures
    PRODUCTS ||--o{ PRODUCT_PACKS : has
    PRODUCTS ||--o{ REGULATORY_RECORDS : has_records
    PRODUCT_PACKS ||--o{ BATCHES : supplied_as
    BATCHES ||--o{ PACK_SERIALS : may_contain
    PRODUCT_PACKS ||--o{ BARCODE_IDENTIFIERS : identified_by
```

A combination product may contain multiple active ingredients, so a many-to-many relation between products and ingredients is usually more flexible than a single `generic_name` text column.

## 5. How a pharmacy operates

A pharmacy platform should model the complete operational lifecycle, not just sales and stock balances.

### 5.1 Purchasing

The pharmacy creates a purchase request or order and selects a supplier.

Record:

- Supplier and supplier account.
- Purchase order number and date.
- Requested products and pack configurations.
- Requested quantities and agreed terms.
- Expected delivery date.
- Approval state.
- Partial or complete fulfilment state.

### 5.2 Receiving and inspection

Compare the delivered goods with the purchase order and supplier invoice.

Capture:

- Ordered quantity.
- Delivered quantity.
- Accepted quantity.
- Rejected, damaged or missing quantity.
- Product and pack identity.
- Batch/lot number and expiry date.
- Supplier invoice and delivery references.
- Receiving user and approval user.
- Reason for discrepancies.

Do not increase available stock before the receiving transaction is accepted.

### 5.3 Storage and inventory

Inventory should be represented by dimensions such as:

- Pharmacy branch and storage location.
- Product and pack.
- Batch/lot.
- Expiry date.
- Quantity and unit.
- Stock status: available, reserved, quarantined, damaged, expired, recalled or otherwise restricted.
- Storage requirements where applicable.

**FEFO (First Expired, First Out)** is a useful stock-allocation principle: prefer the eligible batch with the earliest expiry date. It must never override product-specific storage, quality, dispensing or regulatory restrictions.

### 5.4 Point of sale and dispensing

The POS workflow should:

1. Search by Arabic or English product name, ingredient, pack or barcode.
2. Show strength, dosage form and pack size clearly.
3. Verify that the product and batch are eligible for the intended transaction.
4. Apply prescription or other dispensing controls where required.
5. Confirm available stock and applicable price.
6. Record payment and issue the appropriate receipt.
7. Allocate the quantity to the actual batch or batches used.
8. Write an immutable audit trail for the completed transaction.

Do not allow fuzzy search to silently select a different strength, dosage form or pack.

### 5.5 Returns

A return should not simply add stock back.

Record the original sale or purchase reference, product, pack, batch, quantity, reason, date, user and inspection outcome. The returned quantity may need to be quarantined or otherwise excluded from sale until an authorized person determines its disposition.

### 5.6 Stock counts and adjustments

A physical count should be compared with the system balance. A discrepancy becomes a documented stock adjustment with a reason and user attribution.

For sensitive adjustments, separate the person who creates the adjustment from the person who approves it.

## 6. Regulatory controls, safety and traceability

### 6.1 Prescription and controlled-product rules

Egyptian pharmacy operations are subject to applicable laws, regulations and EDA decisions. Important legal references include:

- Pharmacy Practice Law No. 127 of 1955 and its amendments.
- Narcotics Control Law No. 182 of 1960 and its amendments.
- Applicable ministerial and EDA decisions, schedules and subsequent updates.

Official EDA regulatory reference:  
https://www.edaegypt.gov.eg/en/the-regulatory-reference-of-the-egyptian-drug-authority-eda/laws-and-executive-regulations/

Do not embed dispensing restrictions as a few permanent frontend conditions. Model them as versioned rules with a source, effective date, scope and approval status.

A rules engine may need to answer:

- Does this product require a prescription?
- Is a special prescription format or record required?
- Are there limits on quantity or repeat dispensing?
- Is a specific role required to complete the transaction?
- Is supporting documentation required?
- Is the rule active on the transaction date?

The actual rules and legal interpretation must be reviewed by a responsible pharmacist and regulatory specialist. The software should not invent or infer legal classifications from product names.

### 6.2 Product tracking and serialization

The EDA announced the first phase of its pharmaceutical track-and-trace system in March 2026, initially covering a defined category of imported products in the first schedule, with a phased expansion approach. The announcement described unique serial identification for individual packs.

Official EDA website and announcements: https://www.edaegypt.gov.eg/

The system architecture should distinguish:

- Batch/lot number: identifies a production batch.
- Pack serial number: identifies an individual pack where serialization applies.
- Product/pack identifier: identifies the trade item or pack configuration.
- Supply-chain event: records a relevant movement or status change.

Do not assume that every medicine is subject to identical serialization requirements today. Build a capability that can be enabled by product scope and applicable implementation phase.

### 6.3 Inspection, storage and quality

The EDA's oversight includes inspection and quality-related activities across relevant manufacturing, storage, distribution and dispensing settings.

A pharmacy platform should be able to record, where applicable:

- Storage-condition checks.
- Temperature monitoring and excursions.
- Quarantined and rejected stock.
- Expired or damaged products.
- Product complaints and quality issues.
- Recall notices and affected batches.
- Corrective actions and approvals.

### 6.4 Recall workflow

A recall or stop-sale process should support:

1. Receive and record the notice or quality event.
2. Identify the affected product, pack and batch/serial scope.
3. Block affected inventory from sale or dispensing.
4. Identify branches and locations holding affected stock.
5. Identify relevant receipts and supplier transactions.
6. Record returns, disposals or other authorized outcomes.
7. Produce a traceable report of actions, quantities and responsible users.

A system should be able to answer: **Where is this batch now, how much was received, how much remains, and what happened to the rest?**

## 7. Recommended database architecture

Use separate entities for master data, regulatory references, supply-chain records, inventory and transactions.

### 7.1 Core tables

| Table | Responsibility |
|---|---|
| `active_ingredients` | Scientific ingredient master data |
| `product_ingredients` | Product-to-ingredient relationship and ingredient strength |
| `products` | Commercial product/brand identity |
| `product_packs` | Sellable pack, strength, dosage form and unit configuration |
| `product_categories` | Operational categories |
| `manufacturers` | Manufacturing organizations |
| `marketing_authorization_holders` | Applicant or authorization-holder records |
| `regulatory_records` | Registration and regulatory evidence |
| `regulatory_sources` | Source documents and official references |
| `regulatory_rule_versions` | Versioned dispensing and compliance rules |
| `price_history` | Price records with type, source and effective dates |
| `suppliers` | Wholesalers and distributors |
| `purchase_orders` | Purchase requests and orders |
| `purchase_invoices` | Supplier invoices |
| `goods_receipts` | Receiving transactions |
| `batches` | Batch/lot, expiry and product-pack association |
| `pack_serials` | Serialized individual packs where applicable |
| `branches` | Pharmacy branches |
| `stock_balances` | Derived or maintained stock balance by location and dimensions |
| `stock_movements` | Append-only inventory movement ledger |
| `sales` | Sales and dispensing transactions |
| `sale_items` | Transaction line items |
| `sale_batch_allocations` | Batch quantities allocated to each sale item |
| `prescriptions` | Prescription records when applicable |
| `returns` | Customer and supplier returns |
| `recalls` | Recall and stop-sale events |
| `audit_logs` | Security and business audit history |
| `users`, `roles`, `permissions` | Access control |

### 7.2 Important relationship model

```mermaid
erDiagram
    ACTIVE_INGREDIENTS ||--o{ PRODUCT_INGREDIENTS : linked_to
    PRODUCTS ||--o{ PRODUCT_INGREDIENTS : contains
    MANUFACTURERS ||--o{ PRODUCTS : manufactures
    PRODUCTS ||--o{ PRODUCT_PACKS : has
    PRODUCTS ||--o{ REGULATORY_RECORDS : has
    PRODUCT_PACKS ||--o{ BATCHES : supplied_in
    SUPPLIERS ||--o{ PURCHASE_ORDERS : receives
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : fulfilled_by
    GOODS_RECEIPTS ||--o{ BATCHES : records
    BATCHES ||--o{ STOCK_MOVEMENTS : tracked_by
    BRANCHES ||--o{ STOCK_MOVEMENTS : records
    SALES ||--o{ SALE_ITEMS : contains
    SALE_ITEMS ||--o{ SALE_BATCH_ALLOCATIONS : allocated_from
    BATCHES ||--o{ SALE_BATCH_ALLOCATIONS : consumed_from
```

### 7.3 Example product, pack and batch payload

Illustrative JSON only:

```json
{
  "product": {
    "id": "product_001",
    "brand_name": "Product A",
    "manufacturer_id": "manufacturer_001",
    "product_type": "human_pharmaceutical",
    "regulatory_status": "unverified"
  },
  "ingredients": [
    {
      "ingredient_id": "ingredient_001",
      "strength": "500 mg"
    }
  ],
  "pack": {
    "id": "pack_001",
    "product_id": "product_001",
    "dosage_form": "tablet",
    "pack_size": 20,
    "barcode": null
  },
  "batch": {
    "id": "batch_001",
    "pack_id": "pack_001",
    "batch_number": "LOT-2026-001",
    "expiry_date": "2028-06-30",
    "branch_id": "branch_001"
  }
}
```

Do not put the only stock quantity inside the product master. Stock is a result of movements and allocations, scoped by branch, location, pack, batch and status.

### 7.4 Inventory ledger and transaction integrity

For every inventory-affecting operation, write a movement record with:

- Product and pack.
- Batch and serial reference when applicable.
- Source and destination locations.
- Quantity and unit.
- Movement type and reason.
- Business-document reference.
- User, timestamp and approval metadata.

Use database transactions for operations that affect multiple records. A sale, for example, should not commit the payment while failing to allocate or deduct the relevant inventory. Either all required changes succeed or the transaction is rolled back.

Do not silently delete posted invoices or stock movements. Use cancellation, reversal or compensating transactions while preserving the original audit trail.

## 8. Core business workflows

### 8.1 Purchasing and receiving

```mermaid
flowchart TD
    A[Create purchase request] --> B[Select supplier and packs]
    B --> C[Review quantities and terms]
    C --> D[Approve purchase order]
    D --> E[Receive delivery]
    E --> F[Inspect packs, batches and expiry]
    F --> G{Accepted?}
    G -->|Yes| H[Post goods receipt]
    G -->|Partially| I[Record accepted and rejected quantities]
    G -->|No| J[Reject or quarantine delivery]
    I --> H
    H --> K[Update inventory ledger and supplier balance]
```

### 8.2 Sale and dispensing

```mermaid
flowchart TD
    A[Search product or scan barcode] --> B[Confirm exact pack]
    B --> C[Check regulatory and dispensing rules]
    C --> D{Eligible for this transaction?}
    D -->|No| E[Block and explain the reason]
    D -->|Yes| F[Select eligible batch]
    F --> G[Confirm quantity and price]
    G --> H[Process payment]
    H --> I[Post sale and batch allocation]
    I --> J[Issue receipt and audit event]
```

### 8.3 Recall and quarantine

```mermaid
flowchart TD
    A[Record recall or quality notice] --> B[Identify product and batch/serial scope]
    B --> C[Find affected branches and balances]
    C --> D[Block sale and dispensing]
    D --> E[Record supplier and customer follow-up as applicable]
    E --> F[Record return, disposal or approved disposition]
    F --> G[Close with complete audit report]
```

## 9. Pharmacy application modules and screens

A practical navigation structure may include:

| Module | Main capabilities |
|---|---|
| Dashboard | Sales, gross margin, stock alerts, near-expiry products and operational indicators |
| Product catalogue | Brand, ingredients, packs, barcode, manufacturer and regulatory references |
| POS | Search, barcode scan, sale, dispensing checks, payment, receipt and returns |
| Inventory | Branch stock, batches, expiry, transfers, counts, quarantine and adjustments |
| Purchasing | Suppliers, quotations, purchase orders, invoices, receiving and supplier returns |
| Prescriptions | Prescription capture and applicable dispensing workflow |
| Quality and compliance | Regulatory references, rules, recalls, storage checks and audit trail |
| Finance | Cash, expenses, supplier balances, customer balances and reconciliation |
| Users and permissions | Roles, branch access, approval policies and activity history |
| Reports and analytics | Sales, margin, stock turnover, shortages, expiry, returns and wastage |

### 9.1 Suggested roles

- Owner or system administrator.
- Pharmacy manager.
- Responsible pharmacist.
- Pharmacist.
- Cashier.
- Inventory controller.
- Accountant.
- Auditor or read-only reviewer.

Use least-privilege access. Branch scope and transaction permissions should be explicit. A cashier should not automatically be able to edit regulatory records or approve sensitive stock adjustments.

## 10. Essential business rules

| Rule | Expected system behavior |
|---|---|
| Expired batch | Block sale and dispensing |
| Near-expiry batch | Alert according to configurable thresholds |
| Recalled or quarantined batch | Block availability |
| Disabled or unverified product | Do not treat as approved for sale |
| Insufficient stock | Prevent negative stock by default |
| Duplicate catalogue record | Detect likely duplicates and request review |
| Returned product | Do not automatically restore to saleable stock |
| Sensitive adjustment | Require reason and appropriate approval |
| Price update | Preserve source and effective dates |
| Regulatory rule change | Version the rule; retain historical context |
| Posted transaction | Preserve original record and use reversal/cancellation |
| User action | Record actor, timestamp and relevant before/after values |

These controls should be enforced in the backend and database transaction layer, not only in the user interface.

## 11. Data sources and source-of-truth strategy

No single source should be assumed to contain every field needed by a pharmacy system.

| Source | Appropriate use | Trust and limitations |
|---|---|---|
| EDA EDDB | Official regulatory product search and available product details | Regulatory reference; confirm access terms and freshness |
| EDA OTC and periodic lists | Official list-based classifications and safety references | Store versions and effective dates |
| EDA laws and executive regulations | Regulatory rules and source documents | Requires qualified interpretation |
| Manufacturers and authorization holders | Product and pack information | Verify source and applicable market |
| Licensed suppliers | Purchase, availability and invoice data | Supplier-specific and time-dependent |
| Commercial catalogues | Search assistance, names, ingredients and candidate barcodes | Secondary data; verify before activation |
| Pharmacy's own transactions | Stock, sales, costs and branch operations | Operational system of record |

### 11.1 Source provenance for every important field

For data that can affect regulatory or commercial decisions, consider storing:

- `source_type`
- `source_name`
- `source_url`
- `source_record_id`
- `retrieved_at`
- `effective_from`
- `effective_to`
- `verification_status`
- `verified_by`
- `verified_at`

A field should be able to say not only **what value it contains**, but also **where the value came from and whether it has been verified**.

### 11.2 Third-party catalogues are not regulatory approval

A commercial dataset can accelerate catalogue search and initial data entry. It does not prove that a product is registered, currently marketed, correctly priced or eligible for dispensing.

For the pharmacy project, imported third-party catalogue records should remain unverified and disabled until an authorized reviewer confirms the product, exact pack, applicable EDA record, barcode and other required details. Do not automatically copy stale source prices into the live selling price, and do not invent missing barcodes or regulatory statuses.

## 12. Recommended technical architecture

Start with a modular monolith rather than splitting the first version into many microservices. It is easier to develop, test, deploy and operate while preserving clear module boundaries.

```mermaid
flowchart TB
    UI[Web, Mobile, POS and Barcode Scanner]
    API[Backend API]
    AUTH[Authentication and RBAC]
    CAT[Product and Regulatory Catalogue]
    POS[Sales and Prescriptions]
    INV[Inventory and Batches]
    PUR[Purchasing and Suppliers]
    FIN[Finance and Accounting]
    TRACE[Traceability and Recall]
    REP[Reports and Analytics]
    DB[(PostgreSQL)]
    JOBS[Background Jobs and Notifications]
    EXT[Approved External Data Sources]

    UI --> API
    API --> AUTH
    API --> CAT
    API --> POS
    API --> INV
    API --> PUR
    API --> FIN
    API --> TRACE
    API --> REP
    CAT --> DB
    POS --> DB
    INV --> DB
    PUR --> DB
    FIN --> DB
    TRACE --> DB
    REP --> DB
    JOBS --> DB
    EXT --> CAT
```

### 12.1 Technology options

| Layer | Suggested technology |
|---|---|
| Frontend | Next.js, React and TypeScript |
| UI system | Tailwind CSS and a reusable design system |
| Backend | Next.js API initially, or a separate backend when justified |
| Database | PostgreSQL |
| Data access | Prisma, Drizzle or carefully parameterized SQL |
| Authentication | Secure sessions and role-based access control |
| Background processing | Queue for imports, notifications and scheduled checks |
| Search | PostgreSQL full-text search and trigram matching; dedicated search later if needed |
| Offline POS | IndexedDB with controlled synchronization |
| Observability | Structured logs, metrics and error tracking |
| Testing | Unit, integration and end-to-end tests |

### 12.2 Arabic and English search

Pharmacy search has specific challenges:

- Arabic and English names.
- Transliteration and spelling variations.
- Brand versus active ingredient.
- Strength and dosage-form variations.
- Different pack sizes.
- Multiple barcodes or supplier-specific identifiers.

A useful search layer should support:

1. Arabic and English brand names.
2. Active ingredients.
3. Strength and dosage form.
4. Exact barcode lookup.
5. Alternative names and spelling variants.
6. Manufacturer and category filters.
7. Fuzzy matching with visible match confidence.

Fuzzy search should suggest candidates, not silently choose a clinically or commercially different pack.

### 12.3 API design principles

Prefer explicit, resource-oriented endpoints, for example:

- `GET /api/catalog/products`
- `GET /api/catalog/products/:id`
- `GET /api/products/:id/packs`
- `GET /api/batches?branch_id=...`
- `POST /api/purchase-orders`
- `POST /api/goods-receipts`
- `POST /api/sales`
- `POST /api/returns`
- `POST /api/recalls`
- `GET /api/reports/expiry`

Validate permissions, branch scope, product state, batch state and transaction invariants on the server. Use idempotency keys for operations that may be retried by offline clients or unstable networks.

## 13. Where AI can add value

AI becomes useful after the catalogue, inventory and transaction data are reliable.

| Agent | Useful task | Required human control |
|---|---|---|
| Inventory Agent | Detect low stock and slow-moving items | Approve replenishment decisions |
| Procurement Agent | Suggest purchase quantities from demand and lead times | Approve purchase orders |
| Expiry Agent | Identify expiry risk and recommend stock actions | Approve returns or disposition |
| Sales Analyst | Explain trends, margin and product performance | Validate business interpretation |
| Catalogue Agent | Find duplicates and missing metadata | Verify product identity |
| Compliance Monitor | Detect changes in official lists and source documents | Regulatory review before rule activation |
| Finance Agent | Explain expenses and reconciliation differences | Approve accounting entries |

AI may summarize, detect, compare and recommend. It must not independently approve medicine registration, clinical advice, controlled dispensing, pricing or sensitive stock actions.

## 14. Success metrics

Measure operational correctness, not just screen count or visual design.

Suggested KPIs:

- Physical-to-system stock accuracy.
- Percentage of products with verified pack identity.
- Percentage of batches with recorded expiry dates.
- Percentage of receipts linked to supplier documents and batches.
- Near-expiry stock value.
- Out-of-stock frequency.
- POS transaction completion time.
- Barcode match and mismatch rate.
- Return and wastage value.
- Gross margin accuracy.
- Number of unverified or duplicate catalogue records.
- Recall identification and quarantine time.
- Number of sensitive actions without complete audit evidence.

Each KPI needs a precise formula, reporting period and source table. Do not label a product as a bestseller without transaction evidence and a defined time window.

## 15. Phased implementation roadmap

Build the core data and workflows first. Add advanced intelligence after the operational records are trustworthy.

### Phase 1 — Pharmaceutical foundation

- Product and ingredient catalogue.
- Brand, pack, strength and dosage-form model.
- Categories and manufacturers.
- Barcode and alternate-name support.
- Regulatory records and source provenance.
- Safe catalogue import and duplicate review.

**Acceptance:** a user can identify the exact sellable pack and see whether its regulatory details are verified or unverified.

### Phase 2 — Inventory and purchasing

- Suppliers and supplier accounts.
- Purchase orders and invoices.
- Goods receiving and discrepancy handling.
- Batch and expiry tracking.
- Branch stock and stock movements.
- Counts, transfers, quarantine and returns.

**Acceptance:** every available quantity can be explained by recorded stock movements and batch-level records.

### Phase 3 — POS and dispensing

- Arabic/English search and barcode scan.
- Exact pack selection.
- Backend dispensing checks.
- Batch allocation and FEFO.
- Payments, receipts and returns.

**Acceptance:** a posted sale is linked to the correct product pack, batch allocation, payment and audit event.

### Phase 4 — Finance

- Cash management.
- Expenses and income.
- Supplier and customer balances.
- Payment and reconciliation workflows.
- Profitability reports.

**Acceptance:** financial totals reconcile with posted business transactions under documented accounting rules.

### Phase 5 — Quality and compliance

- Regulatory reference updates.
- Versioned dispensing rules.
- Storage monitoring where applicable.
- Quarantine, recall and traceability workflows.
- Audit and compliance reports.

**Acceptance:** authorized staff can identify, block and report affected stock without deleting historical records.

### Phase 6 — Analytics and AI

- Demand and replenishment analysis.
- Expiry-risk forecasting.
- Slow-moving stock analysis.
- Duplicate catalogue detection.
- Management summaries and anomaly alerts.

**Acceptance:** recommendations are traceable to source data and require approval for sensitive actions.

### Phase 7 — Multi-branch and scale

- Multi-branch inventory.
- Branch-level roles and approvals.
- Offline operation and conflict-safe synchronization.
- Supplier integrations where authorized.
- Performance, backup, disaster recovery and monitoring.

**Acceptance:** branch operations remain consistent, auditable and recoverable under network interruptions and concurrent activity.

## 16. The six concepts every pharmacy-software engineer should understand

1. **Product identity:** What is the commercial product and what ingredients does it contain?
2. **Pack identity:** Which exact strength, dosage form and sellable pack is being handled?
3. **Regulatory identity:** What official record and current rules apply to it?
4. **Batch identity:** Which production batch was received, and what is its expiry date?
5. **Stock identity:** Where is the quantity held, and what is its current condition?
6. **Transaction identity:** Who performed the action, when, why and against which business document?

If the platform is built around these concepts, it can grow from a single-pharmacy POS into a multi-branch pharmacy management system with purchasing, inventory, finance, traceability, compliance and analytics.

---

## Official references and further reading

1. **Egyptian Drug Authority (EDA):** https://www.edaegypt.gov.eg/
2. **Egyptian Drug Database (EDDB):** https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx
3. **EDA EDDB search mechanism guide:** https://edaegypt.gov.eg/media/ajqiccqc/np-ppma-18-mechanism-of-egyptian-drug-database-eddb-searching-tool.pdf
4. **EDA periodic pharmaceutical-care lists:** https://www.edaegypt.gov.eg/en/publications-reports-and-eda-in-numbers/eda-publications/periodic-lists/periodic-lists-of-the-central-administration-for-pharmaceutical-care/
5. **EDA regulatory reference, laws and executive regulations:** https://www.edaegypt.gov.eg/en/the-regulatory-reference-of-the-egyptian-drug-authority-eda/laws-and-executive-regulations/
6. **Unified Procurement Authority (UPA):** https://upa.gov.eg/
7. **Ministry of Health and Population:** https://www.mohp.gov.eg/

**Implementation reminder:** Re-check official publications and applicable decisions at the time each feature is implemented. Regulatory lists and requirements can change. Keep the source document, version, effective date and review history with the software rule derived from it.
