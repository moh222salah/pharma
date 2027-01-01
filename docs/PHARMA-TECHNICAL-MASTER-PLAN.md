# Pharma — Technical Master Plan
## Competitive Benchmarking, Target Architecture, Integration Strategy & Non-Destructive Delivery Standard

**Document ID:** PHARMA-ENG-MASTER-001  
**Version:** 1.0  
**Date:** 2027-01-01  
**Repository:** https://github.com/moh222salah/pharma  
**Production application:** https://pharma-phi-three.vercel.app/  
**Status:** Strategic engineering baseline. Implementation and runtime verification are tracked separately.

---

## 1. Purpose, scope and authority

This document is the consolidated technical reference for future analysis, architecture, integrations and development of Pharma. It brings together the project's product direction, the competitive-intelligence work in the repository, and the engineering controls required to protect existing behavior and data.

This is a planning and governance document. It does not claim that every capability described below is already implemented, production-ready, certified, or contractually available from a third party.

Every capability must be classified as one of:

- **Source-present:** evidence exists in the current source tree.
- **Partially implemented:** some components exist, but the complete business workflow is not proven.
- **Not verified:** evidence is insufficient or runtime tests have not been performed.
- **Planned:** target capability for a future release.
- **Externally dependent:** requires credentials, vendor agreement, official onboarding, sandbox acceptance or regulatory approval.

A UI screen, route, type definition or README statement alone does not prove production readiness.

## 2. Product north star

Build a dependable Egypt-first pharmacy operating platform that can expand across MENA through country-specific adapters. Pharma should combine:

1. Reliable checkout that can continue locally during network outages.
2. Traceable inventory at branch, location, batch and serialized-pack level where applicable.
3. Governed medicine master data with provenance and freshness.
4. Procurement and supplier intelligence that reduces stock-outs and expiry loss.
5. Financial controls and reconciled multi-branch reporting.
6. Regulatory integrations that do not make local checkout dependent on external service availability.
7. Secure, explainable analytics and AI with human approval for consequential actions.

The competitive objective is not maximum screen count. It is measurable correctness, operational continuity, auditability, integration quality and low-friction pharmacy workflows.

## 3. Current technical baseline

The repository's documented stack includes:

| Layer | Documented technology |
|---|---|
| Web application | Next.js 15, React 19 |
| Language | TypeScript |
| Server/API | Next.js App Router and server-side routes |
| Database | PostgreSQL |
| Local offline persistence | IndexedDB with idb |
| Application shell | Service Worker / PWA capabilities |
| Barcode | ZXing |
| Receipt barcode generation | bwip-js |
| E2E tooling | Playwright |
| Localization | Arabic and English; RTL/LTR |
| Primary market | Egypt; EGP |
| Hosting | Vercel |

The preferred near-term architecture is a **modular monolith**: clear domain boundaries and contracts within the existing deployable application. Do not introduce microservices merely for fashion. Split services only when measured scaling, isolation, ownership or availability requirements justify the operational cost.

### 3.1 Capabilities documented in the project review

The internal competitive review records source-level evidence for POS, barcode lookup, products, branch stock, batches and expiry, FEFO-related behavior, returns, purchasing/receiving, transfers, shifts/cash, customers, loyalty, role-based access, audit records, and an offline outbox/synchronization direction.

These are not all runtime-certified by this document. In particular, the complete offline lifecycle, concurrent multi-device behavior, conflict resolution, restore readiness, accounting completeness and regulatory acceptance require dedicated verification.

### 3.2 Explicit gaps and unknowns

Treat the following as work to verify or plan, not as completed features:

- Full clean-database backup restore rehearsal.
- A documented offline capability matrix for every workflow.
- Multi-device sync, duplicate delivery and conflict test coverage.
- Durable audit-log tamper resistance.
- MFA and dedicated CSRF controls where required by the deployment model.
- Complete double-entry general ledger, AP/AR, reconciliation and period close.
- Governed Egyptian drug master data and update provenance.
- Fully accepted ETA and EDA production integrations.
- Clinical content governance, licensed interaction data and insurance workflows.
- Operational monitoring for sync backlog, failed integrations and backup age.

## 4. Competitive landscape and benchmarking method

The competitive index in the repository identifies products and categories for investigation across Egypt, MENA and international markets. Product names and advertised feature lists must not be treated as proof of a working capability. Editions, contracts, deployment models and release dates may differ.

### 4.1 Egypt-focused systems

| Product / provider | Benchmark areas | Evidence still required |
|---|---|---|
| E-Stock | Checkout speed, inventory, expiry, suppliers, reporting, branch support | Current edition, offline behavior, concurrent devices, sync, data export, live demo |
| PharmaFly Classic / Pro / Cloud Pro | Barcode, stock, expiry, branch operations, cloud capabilities, regulatory claims | Exact edition and feature availability; vendor demonstration and test evidence |
| B-Connect ePlus / eChain | Pharmacy and chain operations, central supply, customer and loyalty workflows | End-to-end workflow evidence, permissions, offline and reconciliation behavior |
| SofTech Smart Business | ERP, branches, stock, finance and operational reports | Depth of pharmacy-specific batch and dispensing workflows |
| PharmaSyst | Sales, returns, purchasing, stock and accounting | Current version, actual workflow coverage and data portability |
| EasyPharm | POS, suppliers, customers, expenses and reports | Costing, profitability, audit and reconciliation behavior |
| Elnozom / PharmaLink | Ordering, delivery, customer and supply workflows | Full order-to-cash lifecycle and supported integrations |
| DawaaBank | Supplier network, offers and procurement | Product scope, market coverage and actual integration model |
| Dose, PharmaSync, Amedra, PharmacyPlus | Drug information, pharmacy workflows and supporting services | Product identity, current edition, sources, offline and export capability |

**E-Stock caution:** available project research does not establish enough technical detail to assert that a particular E-Stock capability is absent or present. Obtain the current edition and perform the same scripted scenarios used for Pharma. Never infer a negative feature claim from missing public documentation.

### 4.2 Regional and international references

Regional references include iCare Plus/NITCO, ODEX Pharma and Aumet for pharmacy operations, supply-chain connectivity and market-specific workflows. International reference products include PioneerRx, PrimeRx, McKesson EnterpriseRx and BestRx for pharmacy workflow maturity. ERP references such as Microsoft Dynamics, Odoo and LS Central can inform accounting, inventory, permissions and multi-branch design.

These products are not necessarily direct competitors in Egypt. US insurance and prescription workflows must not be copied into Egypt without local legal and operational adaptation. Saudi ZATCA/SFDA/RSD/NPHIES requirements must remain separate from Egyptian ETA/EDA requirements.

### 4.3 Weighted benchmark scorecard

Score each product from 0 to 5, with evidence attached to every score.

| Domain | Weight |
|---|---:|
| POS and dispensing speed | 10% |
| Drug catalog and search | 10% |
| Inventory, batches, expiry and recall | 15% |
| Procurement and suppliers | 10% |
| Multi-branch and warehouse operations | 10% |
| Offline operation and synchronization | 15% |
| Finance and controls | 10% |
| Local regulatory integration | 10% |
| Security, permissions and data export | 5% |
| UX and support | 5% |
| **Total** | **100%** |

Scoring: 0 = verified absent; 1 = manual workaround; 2 = partial; 3 = complete basic workflow; 4 = automated and auditable; 5 = independently evidenced, measured and superior. Mark unverified claims as **Unknown**, not zero.

For each competitor retain vendor, product edition, version/date, deployment mode, geography, tested scenarios, sanitized evidence, result, limitation and verification date.

## 5. Target architecture

### 5.1 Logical layers

1. **Clients:** desktop, laptop, tablet, mobile, PWA and supported touch devices.
2. **Experience layer:** Next.js/React, accessible components, Arabic RTL and English LTR.
3. **Domain modules:** POS, catalog, drug intelligence, inventory, procurement, transfers, shifts, finance, customers, compliance, reporting and analytics.
4. **Persistence:** PostgreSQL as central transactional store; IndexedDB for explicitly supported local workflows.
5. **Integration and sync:** transactional outbox/inbox, idempotency, retries, reconciliation, audit and monitoring.
6. **External providers:** ETA, EDA, suppliers, insurers, payment providers, delivery providers and country-specific services.

### 5.2 Domain boundaries

| Module | Owns |
|---|---|
| Identity & Access | Users, sessions, roles, permissions and device identity |
| Organization | Company, branches, locations and devices |
| Product Catalog | Product identity, pack, identifiers, barcode and commercial attributes |
| Drug Intelligence | Ingredients, forms, strengths, governed clinical information and sources |
| Inventory | Batches, quantities, movements, reservations, quarantine and valuation inputs |
| POS | Cart, sale, payment allocation, receipt and returns |
| Procurement | Suppliers, quotations, purchase orders and receiving |
| Transfers | Inter-branch dispatch, receipt and discrepancy handling |
| Shift & Cash | Shift lifecycle, drawers, cash counts and closure |
| Customer & CRM | Customer profiles, balances, loyalty, consent and communication preferences |
| Finance | Chart of accounts, journal, AP, AR, reconciliation and period close |
| Regulatory | ETA/EDA and future country adapters |
| Reporting | Operational and financial read models |
| Intelligence | Forecasting, anomaly detection and read-only assistant capabilities |

Keep business rules in domain/service layers, not only in React components. Enforce authorization on the server for every sensitive operation.

## 6. Medicine catalog and identity model

A medicine is not merely a name, price and quantity. Keep these concepts distinct:

- Ingredient / active substance.
- Commercial product and manufacturer.
- Pharmaceutical form.
- Strength and concentration.
- Pack and unit-of-measure conversion.
- GTIN and other identifiers.
- Barcode symbologies and aliases.
- Batch/lot and expiry.
- Serial number where required.
- Branch and storage location stock.
- Stock movements and source documents.

Conceptual relationship:

    Ingredient
      └── Product
           ├── Form / Strength
           ├── Pack
           │    └── GTIN / Barcode aliases
           └── Batch
                ├── Expiry
                ├── Lot number
                └── Serial numbers (where applicable)

    Branch / Location
      └── Stock position derived from movements

Do not merge products solely by fuzzy name. Two products with the same ingredient may differ in strength, form, manufacturer, pack size, release mechanism or regulatory status. Therapeutic equivalence is a separate pharmacist-governed decision, not a string-matching result.

### 6.1 Catalog quality and import governance

Use staged ingestion:

1. Import to staging.
2. Normalize names, pack sizes and identifiers.
3. Validate required fields and identifier checks.
4. Detect duplicates and conflicts.
5. Compare with current Pharma records.
6. Produce a human-readable preview and change report.
7. Approve records and field-level changes.
8. Activate reversibly with provenance and version.
9. Monitor rejected and stale records.

Every imported field should retain source, source version, retrieval date, verification status and reviewer where relevant. Missing barcode or ingredient data must remain explicitly missing; never fabricate values.

Previous project discussion cited a working catalog sample of 27,617 records with missing fields (including barcode, active ingredient and manufacturer). Treat that sample as a data-quality baseline to revalidate against the actual source file, not as a guarantee of current catalog completeness.

## 7. Inventory, batches, FEFO and recall

### 7.1 Movement ledger

Treat stock as a traceable ledger of movements rather than an unexplained mutable number. Movement types include purchase receipt, sale, customer return, supplier return, transfer out/in, adjustment, damage, expiry write-off, recall quarantine and opening balance.

Each movement should retain stable movement and operation IDs, product/pack/batch/serial references, branch and location, quantity and unit, movement type and reason, source document and reversal reference, actor/device/timestamps, and approval/audit metadata where required.

Balances may be materialized for performance, but must be reproducible from movement history and reconciled.

### 7.2 FEFO controls

Apply FEFO on the server, not just in the UI. Test expired batches, near-expiry batches, multiple batches, partial returns to the original batch, quarantined/recall stock, insufficient stock, and offline sales competing across devices.

### 7.3 Recall workflow

Identify affected product/batch/serials; locate all branches and receipts; quarantine or block sale according to the applicable instruction; calculate sold and remaining quantities; record disposition; generate an auditable report; and retain who performed each action and when.

## 8. Offline-first and synchronization architecture

Offline checkout is a major potential differentiator only if data integrity is demonstrated. Do not claim the entire ERP works offline merely because a PWA shell or POS outbox exists.

### 8.1 Local-first transaction lifecycle

1. Load the minimum authorized branch/device dataset.
2. Validate locally against the last known permitted state.
3. Persist the sale and its payment allocation atomically in local storage.
4. Create a durable outbox record with a stable operation ID.
5. Show a clear locally-saved / pending-sync state.
6. On connectivity, submit operations with idempotency keys.
7. Validate authorization and business constraints on the server.
8. Persist server-side effects transactionally.
9. Return an acknowledgement and canonical server references.
10. Reconcile conflicts visibly; never silently overwrite another transaction.
11. Retain local data until acknowledgement is durable and retention policy permits cleanup.

### 8.2 Illustrative operation contract

    type OfflineOperation = {
      operationId: string;
      deviceId: string;
      localSequence: number;
      operationType: string;
      branchId: string;
      createdAtDevice: string;
      schemaVersion: number;
      payload: unknown;
      status: "pending" | "syncing" | "synced" | "conflict" | "failed";
      retryCount: number;
    };

This is a target contract example, not an instruction to replace the current schema without source inspection and a migration plan.

### 8.3 Synchronization invariants

- Retrying the same operation ID must never create a second sale.
- The client must not delete a pending operation before durable acknowledgement.
- Device clock alone must not determine authoritative ordering.
- Branch and user authorization must be checked server-side.
- Conflicts must retain both source facts and a resolution record.
- External provider outages must not erase a locally persisted sale.
- Schema versions must be explicit and migration-compatible.
- Retry must use bounded backoff and expose terminal failures.
- Sensitive local data must be minimized and protected on shared devices.

### 8.4 Offline capability matrix

| Workflow | Target policy |
|---|---|
| Sale using cached, authorized data | Offline, subject to defined limits |
| Local invoice persistence | Required before network submission |
| Receipt printing | Depends on supported device/printer path |
| Shift closure | Offline only after full lifecycle and reconciliation tests |
| Returns | Requires original sale proof and explicit conflict policy |
| Purchasing | Online by default until safely designed |
| Branch transfers | Online by default |
| User/permission administration | Online |
| Central reporting | Online; local cached summaries must show freshness |

## 9. Egyptian regulatory integrations

Regulatory functionality must be isolated behind adapters. The core sale and inventory domains must not become dependent on an external authority being reachable.

### 9.1 ETA — Egyptian Tax Authority

Use the current official ETA SDK and applicable eInvoice/eReceipt specifications. Confirm the taxpayer's actual obligations, document type, onboarding and credentials before implementation.

Target responsibilities:

- Map internal sales/returns to the correct tax document model.
- Manage taxpayer, branch and POS identities.
- Apply official signing/authentication requirements.
- Maintain a durable submission queue.
- Store external document UUID/reference and status.
- Process acceptance, rejection, cancellation or correction flows as officially supported.
- Retry safely with idempotency and reconciliation.
- Provide an operational screen for pending and rejected documents.
- Never label a document accepted without an authority response.

Official references:
- https://sdk.invoicing.eta.gov.eg/einvoicingapi/
- https://sdk.invoicing.eta.gov.eg/ereceiptapi/

### 9.2 EDA — pharmaceutical traceability

Review the latest official EDA onboarding, technical specifications and the role-specific obligations that apply to the pharmacy. Do not assume every event required of manufacturers or distributors is also required of a retail pharmacy.

Potential technical requirements include GS1 DataMatrix parsing and handling of GTIN, batch/lot, expiry and serial identifiers where applicable; location mapping; event creation; submission status; and traceable reconciliation.

The parser must be versioned and tested against official examples. Do not hard-code one date representation for all GS1 contexts. Validate Application Identifiers and date semantics against the applicable specification.

Official starting points:
- https://www.edaegypt.gov.eg/en/services/track-and-trace/
- https://edaegypt.gov.eg/media/paif1cpf/egyptian-track-trace-for-pharmaceutical-eptts-technical-faq-phase-1-_2026.pdf
- https://gs1eg.org/en/track-and-trace-system/

### 9.3 Country adapters

Keep country rules separate:

- Egypt: ETA, EDA and applicable Egyptian data/tax requirements.
- Saudi Arabia: ZATCA, SFDA/RSD and NPHIES where applicable.
- UAE and Jordan: separate regulatory adapters after local discovery.

This is an architecture roadmap, not a claim that these integrations are implemented or approved.

## 10. Finance and ERP controls

Plan for a true double-entry accounting model, not only sales summaries.

Target modules: chart of accounts, general ledger, AP, AR, cash/bank, expenses, inventory valuation, COGS, branch cost centers, tax posting, reconciliation, period close and audit.

Every journal must balance. Posted journals should be corrected through traceable reversals rather than destructive edits. Every entry must link to its source transaction. Inventory transfers must not create artificial profit. Accounting policies, costing method and Egyptian tax treatment require review by a qualified local accountant.

| Business event | Expected accounting treatment |
|---|---|
| Sale | Revenue, applicable tax, payment/receivable and COGS |
| Return | Reversal/adjustment of revenue, settlement and cost according to policy |
| Purchase receipt | Inventory/expense recognition and supplier liability as applicable |
| Supplier payment | Reduce liability and cash/bank |
| Expense | Expense account and correct branch/cost center |
| Inter-branch transfer | Reclassify inventory location, not artificial revenue |
| Stock adjustment | Traceable adjustment with reason, approval and financial effect |

Acceptance: balanced journals, reconciled trial balance, traceable source documents, and agreement between operational and financial reports.

## 11. Procurement intelligence

A procurement recommendation engine should consider sales velocity, seasonality, supplier lead time, safety stock, current sellable inventory, stock in transit, branch distribution, expiry risk, promotions, bonus quantities, discounts, freight and applicable taxes.

Expected outputs:

- Stock-out risk and expected depletion date.
- Suggested order quantity with explanation.
- Excess and slow-moving stock.
- Expiry exposure.
- Supplier quotation comparison.
- Net landed unit cost.
- Inter-branch transfer suggestion before a new purchase.

AI may draft recommendations and purchase orders, but a human with the correct permission must approve any order, price change or stock-impacting action. Show the inputs and reasoning; do not fabricate certainty.

## 12. Clinical information, insurance and customer services

Clinical features require licensed, maintained, source-attributed content and pharmacist oversight. Distinguish exact generic/product identity from therapeutic alternatives. Interaction, contraindication, duplicate-therapy and allergy alerts must show source, version, severity and update date.

Do not implement autonomous prescribing or automatic therapeutic substitution. Insurance eligibility, authorization, claims, rejection and remittance require payer-specific contracts, test environments and local legal review.

Customer communication must be consent-aware, support opt-out and retain appropriate audit evidence. Delivery and B2B workflows need end-to-end order, payment, refund and settlement reconciliation.

## 13. Security, privacy and governance

Required controls:

- Server-side authorization for every sensitive API and operation.
- Branch/tenant scoping enforced in queries and service boundaries.
- MFA for privileged accounts where supported.
- CSRF protection appropriate to the authentication model.
- Rate limiting that works across deployed instances.
- Secure secret storage; redact credentials and personal data from logs.
- Encryption in transit and protected backups.
- Device registration and revocation for offline clients.
- Audit trail for privileged, financial and stock-impacting actions.
- Retention, export and deletion policies consistent with applicable law.
- Dependency and vulnerability review.
- Incident response and credential rotation procedures.

Audit records should be append-only at the application level, with tamper-evidence or protected storage where appropriate. A conventional database table alone is not a guarantee against privileged database modification.

## 14. API and event contracts

Use versioned, validated and documented APIs. Every sensitive route needs server-side authorization, branch scoping, stable identifiers, consistent error responses, correlation IDs and appropriate pagination. Financial and stock-impacting writes need idempotency.

Illustrative future routes (not a statement that they already exist):

    /api/v1/catalog/products
    /api/v1/catalog/identifiers/resolve
    /api/v1/inventory/branches
    /api/v1/inventory/batches
    /api/v1/inventory/movements
    /api/v1/inventory/availability
    /api/v1/pos/sales
    /api/v1/pos/returns
    /api/v1/pos/shifts
    /api/v1/procurement/suppliers
    /api/v1/procurement/purchase-orders
    /api/v1/procurement/receipts
    /api/v1/transfers
    /api/v1/sync/outbox
    /api/v1/sync/acknowledgements
    /api/v1/sync/conflicts
    /api/v1/regulatory/eta/submissions
    /api/v1/regulatory/eda/events
    /api/v1/reports/sales
    /api/v1/reports/inventory
    /api/v1/reports/finance

Suggested domain events: SaleCompleted, SaleReturned, ShiftOpened, ShiftClosed, StockReceived, StockTransferred, StockAdjusted, BatchExpired, BatchRecalled, PurchaseOrderApproved, RegulatoryDocumentSubmitted, RegulatoryDocumentAccepted and RegulatoryDocumentRejected.

Events should carry event ID, type, schema version, aggregate ID, branch, actor, device, timestamp, correlation ID, payload and source-document reference.

## 15. User experience, devices and printing

Support desktop, laptop, tablet and mobile layouts, keyboard and touch workflows, supported barcode scanners, 2D DataMatrix scanners and thermal printers. Test actual hardware; keyboard-wedge support does not prove compatibility with every scanner or printer protocol.

Keep Arabic RTL and English LTR as true layout modes. Verify numeric, currency and mixed-direction text. Checkout should prioritize fast scanning, clear quantity/price, payment and stock feedback. Offline, pending sync, conflict, printer and stale-data states must be visible and unambiguous.

Receipt data must have one canonical source across on-screen view, browser print and supported ESC/POS output. Reprints should be traceable and clearly identified.

## 16. Delivery roadmap and exit criteria

### Release 0 — Protect the working baseline (P0)

Scope: clean restore rehearsal; offline capability matrix; multi-device synchronization and idempotency tests; regression suite for sale, return, shift, batch, FEFO, purchase, transfer and RBAC; monitoring for sync backlog, conflicts, failed integrations and backup age; security-hardening design.

Exit:
- Clean restore verified.
- No duplicate sales on repeated sync.
- Offline workflows labelled accurately.
- Critical E2E tests pass on the exact tested commit.
- No unreviewed production schema or data changes.

### Release 1 — Egyptian catalog and compliance foundation (P0/P1)

Scope: versioned Egyptian medicine master data; barcode/GTIN normalization and duplicate review; catalog provenance and freshness; reversible import and activation; ETA adapter after official onboarding and credentials; EDA/DataMatrix adapter after role-specific official onboarding.

Exit:
- Official sandbox evidence retained.
- Production only after formal acceptance.
- Idempotent, versioned and reversible catalog updates.
- No overwrite based solely on fuzzy name match.

### Release 2 — Intelligent procurement (P1)

Scope: sales velocity and seasonality; stock coverage, safety stock and lead-time model; supplier quote normalization; net landed unit cost; expiry-aware recommendations; draft purchase orders with manager approval.

Exit: backtest on historical periods; explainable recommendations; human approval before order submission; no automatic stock or price changes.

### Release 3 — Finance and chain ERP (P1)

Scope: double-entry ledger and chart of accounts; posting rules for sales, returns, purchases, transfers and expenses; supplier AP and customer AR; cash/bank reconciliation; branch cost centers and consolidated reports; period close and audit.

Exit: debits equal credits; trial balance and branch P&L reconcile to source transactions; accounting policy reviewed by qualified Egyptian accountant.

### Release 4 — Pharmacist intelligence and insurance (P1/P2)

Scope: source-versioned drug information; generic equivalence and differentiated alternatives; licensed interaction/alert service; prescription lifecycle and refill controls; insurance eligibility, authorization, claims and remittance.

Exit: pharmacist in the loop; no autonomous prescribing or substitution; content governance and update SLA; payer sandbox/certification evidence.

### Release 5 — Customer, delivery and B2B (P2)

Scope: delivery and dispatch; consent-aware customer communication; branch-aware e-commerce catalog; B2B price lists, credit limits, collections and returns; loyalty and campaign controls.

Exit: order/payment/refund/settlement reconciles; privacy and consent tested; retry cannot duplicate loyalty credit.

### Release 6 — Decision intelligence (P2)

Scope: owner and branch dashboards; forecasting and anomaly detection; read-only Arabic/English natural-language analytics; source-linked explanations; OCR-to-draft purchase documents.

Exit: role and branch authorization applied before retrieval; no unrestricted SQL or secrets exposure; evaluation dataset and error thresholds defined; every generated answer links to source records and uncertainty.

## 17. Acceptance test catalog

| ID | Scenario | Acceptance condition |
|---|---|---|
| POS-001 | Barcode sale | Correct product, price and single invoice |
| POS-002 | Multiple payment methods | Allocations reconcile to invoice total |
| INV-001 | Multiple valid batches | FEFO selection is correct |
| INV-002 | Expired batch | Server rejects sale |
| INV-003 | Partial customer return | Correct original batch and quantity restored |
| INV-004 | Inter-branch transfer | Dispatch and receipt reconcile |
| OFF-001 | Network loss during checkout | Sale persists locally |
| OFF-002 | App/device restart | Pending sale remains recoverable |
| OFF-003 | Repeated sync request | No duplicate server-side sale |
| OFF-004 | Two offline devices | Conflict is explicit and auditable |
| SHIFT-001 | Shift closure | Cash/payment totals reconcile under supported mode |
| FIN-001 | Cash reconciliation | Difference is explained and recorded |
| SEC-001 | Cross-branch API request | Server denies unauthorized access |
| SEC-002 | Audit tampering attempt | Prevented or detectable |
| BAK-001 | Clean restore | Application starts and sampled records reconcile |
| REG-001 | Regulatory submission retry | No duplicate external document |
| UX-001 | Mobile/tablet/desktop | No critical overflow or blocked workflow |

Test results must record repository commit SHA, environment, test data, steps, expected result, actual result, logs/evidence and tester. Untested means **NOT RUN**, never PASS.

## 18. KPIs

Establish a real usage baseline before committing numeric targets.

| KPI | Definition |
|---|---|
| Offline sale completion | Successful local sales / attempted offline sales |
| Lost operations | Missing operations after reconciliation; target zero |
| Duplicate operations | Duplicate financial/stock operations; target zero |
| Sync recovery time | Time from connectivity restoration to queue drain |
| Conflict rate | Conflicts / synchronized operations, by reason |
| Restore success | Successful clean restores / scheduled rehearsals |
| Stock accuracy | Physical count compared with system quantity |
| Expiry loss | Expired write-off value / cost of goods |
| Stock-out rate | Unavailable demand events / total demand events |
| Forecast quality | WAPE or suitable category-level metric |
| Procurement savings | Comparable net landed cost improvement |
| Checkout latency | Barcode-to-cart and payment completion p50/p95 |
| Integration health | Queued, failed, acknowledged and reconciled events |

## 19. Non-destructive engineering protocol

All future implementation must follow:

**Root Cause → Baseline/Backup → Minimum Change → Verification → Rollback**

1. Identify the root cause from source and reproducible behavior.
2. Record current branch, commit SHA, working-tree state and relevant test baseline.
3. Back up data before any operation that can affect persistent data.
4. Make the smallest scoped change; preserve existing business rules.
5. Verify typecheck, build, focused tests, regression tests and relevant runtime behavior.
6. Record actual results and evidence.
7. Define rollback before deployment and verify the rollback path where practical.

### 19.1 Protected invariants

- Existing sales, returns, shifts and payment behavior.
- Product, customer, supplier and branch records.
- Batch, expiry, FEFO and stock movement history.
- Roles, permissions and audit history.
- Offline outbox and synchronization semantics.
- Existing API contracts and production configuration.
- Current Egypt-specific behavior and integrations.

### 19.2 Database and migration rules

- No destructive schema changes without impact analysis and approval.
- No production migration before isolated testing and a documented backup/restore plan.
- No bulk production data mutation without explicit approval and reconciliation.
- No catalog overwrite from fuzzy matching.
- No deletion of posted invoices or stock movements; use traceable reversal workflows.
- Prefer additive, backward-compatible changes.
- Keep rollback and compatibility plans for every migration.

Use proof tags only when true, for example: DB_WRITE=NO, MIGRATION=NO, RESTART=NO, CORE_MODIFICATION=NO, UI/CSS ONLY. Never claim a tag that contradicts the actual operation.

## 20. Definition of Done for every future engineering task

Every task/PR must state:

- User and business outcome.
- Exact source files, routes, components and data models affected.
- Protected workflows and explicit non-goals.
- Data impact and migration/rollback plan.
- API, permission and branch-scope changes.
- Offline and idempotency impact.
- Test plan and acceptance evidence.
- Deployment and monitoring plan.
- Owner and release target.

A release is not approved merely because it compiles. Require typecheck, production build, focused domain tests, critical E2E regression, authorization tests, data-integrity checks and offline tests where affected. Record the exact commit that was tested.

## 21. Required owner inputs before production rollout

Collect and validate:

- Branch count, branch identities and storage locations.
- Number and type of POS and admin devices.
- Scanner and printer models and connection methods.
- Existing system export formats and sample data.
- Product, stock, batch, supplier and customer files.
- Taxpayer onboarding and applicable ETA document obligations.
- EDA role-specific onboarding and location identifiers.
- Costing, stocktake and adjustment policies.
- Supplier terms, lead times, bonuses and discounts.
- Insurance contracts and payer interfaces.
- Delivery, payment and settlement requirements.
- Expected concurrent offline devices and outage duration.
- User roles, approval limits and financial policies.

Never migrate the full legacy dataset before profiling, cleaning, mapping, sampling and reconciling it.

## 22. Strategic conclusion

Pharma should evolve without a rewrite. Preserve the existing application and business logic, prove the reliability of the current POS and offline foundation, then add governed catalog and regulatory adapters, procurement intelligence, financial ERP, pharmacist workflows and decision intelligence in controlled releases.

The strongest differentiators are:

1. Verified offline continuity and multi-device data integrity.
2. Batch-level inventory, FEFO, recall and accurate drug identity.
3. Egyptian regulatory readiness based on official specifications.
4. Explainable procurement that reduces expiry and stock-outs.
5. Reconciled multi-branch financial control.
6. Secure, bilingual and device-friendly operation.
7. Regional expansion through independent country adapters.

The governing principle is simple: **build on the working system, preserve its data, make every important operation traceable, and prove every release.**

## 23. Reference sources

Official and standards starting points; re-check the latest applicable version before implementation:

- Egyptian Tax Authority eInvoicing API: https://sdk.invoicing.eta.gov.eg/einvoicingapi/
- Egyptian Tax Authority eReceipt API: https://sdk.invoicing.eta.gov.eg/ereceiptapi/
- Egyptian Drug Authority track-and-trace service: https://www.edaegypt.gov.eg/en/services/track-and-trace/
- EDA EPTTS Phase 1 technical FAQ: https://edaegypt.gov.eg/media/paif1cpf/egyptian-track-trace-for-pharmaceutical-eptts-technical-faq-phase-1-_2026.pdf
- GS1 Egypt track and trace: https://gs1eg.org/en/track-and-trace-system/
- GS1 DataMatrix overview: https://www.gs1ie.org/standards/data-carriers/barcodes/gs1-data-matrix/

## 24. Related repository documents

This master plan complements, rather than replaces, the existing documents:

- docs/COMPETITIVE-INDEX.md
- docs/COMPETITIVE-INTELLIGENCE.md
- docs/COMPETITIVE-FEATURE-MATRIX.md
- docs/PHARMA-GAP-ANALYSIS.md
- docs/PHARMA-ROADMAP.md
- docs/NON-DESTRUCTIVE-PROTOCOL.md
- docs/COMPETITIVE-ACCEPTANCE-TESTS.md
