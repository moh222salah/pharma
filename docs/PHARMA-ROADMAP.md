# Pharma Product & Engineering Roadmap

**Planning baseline:** `88640d9f0fb42357da6e9204a403de0789b67252`  
**Planning horizon:** 2027 releases; dates are sequencing guidance, not delivery commitments.

## Product north star

Build the most dependable Egypt-first pharmacy operating platform by combining local-first checkout, traceable stock, governed drug information, explainable procurement, trusted financials and country-specific compliance.

## Release 0 — Protect what already works (P0)

**Scope**
- Clean PostgreSQL restore rehearsal.
- Offline capability matrix.
- Multi-device sync and idempotency test suite.
- Regression suite for sale, return, shift, batch, FEFO, purchase, transfer and RBAC.
- Operational monitoring for sync backlog, conflicts, failed integrations and backup age.
- Security hardening design.

**Exit gates**
- Restore into isolated clean DB verified.
- No duplicate sales on repeated sync.
- Every offline workflow labelled accurately.
- Existing critical E2E flows pass on exact tested commit.
- No unreviewed schema or production data change.

## Release 1 — Egypt compliance and catalogue foundation (P0/P1)

**Scope**
- ETA adapter implementation only after credentials and current official specs are supplied.
- EDA DataMatrix / track-and-trace adapter only after official onboarding.
- Versioned Egyptian medicine master-data ingestion.
- Barcode / GTIN normalization and duplicate review.
- Catalogue provenance and freshness dashboard.
- Product import preview, validation and reversible activation.

**Exit gates**
- Authority sandbox evidence retained.
- Production status only after official acceptance.
- Catalogue updates are idempotent, source-versioned and reversible.
- No existing product is overwritten solely by fuzzy name match.

## Release 2 — Intelligent procurement (P1)

**Scope**
- Sales velocity and seasonality features.
- Stock coverage, safety stock and lead-time model.
- Supplier quote collection and normalized comparison.
- Net landed unit cost including bonus, discount, tax and freight where applicable.
- Expiry-aware purchase suggestions.
- Draft purchase orders with manager approval.
- Slow-moving / dead-stock and excess-stock analysis.

**Exit gates**
- Backtest against historical periods.
- Explainable quantity and supplier recommendation.
- Human approval before PO submission.
- No automatic change to stock or prices.

## Release 3 — Finance and chain ERP (P1)

**Scope**
- Chart of accounts and double-entry ledger.
- Configurable posting rules for sale, refund, purchase, stock adjustment, transfer and expenses.
- Supplier AP and customer AR aging.
- Cash/bank reconciliation.
- Branch cost centers and consolidated reports.
- Period close and audit.
- HR/payroll only after legal/payroll requirements are defined.

**Exit gates**
- Debits equal credits for every journal.
- Trial balance and branch P&L reconcile to source transactions.
- Existing customer/supplier ledgers remain compatible.
- Accounting policy reviewed by qualified Egyptian accountant.

## Release 4 — Pharmacist intelligence and insurance (P1/P2)

**Scope**
- Searchable drug information with source/version.
- Exact generic equivalence and clearly differentiated therapeutic alternatives.
- Drug interaction / duplicate therapy / allergy alert service from licensed, maintained source.
- Prescription lifecycle and refill controls.
- Insurance eligibility, authorization, claims, rejection and remittance workflows.

**Exit gates**
- Pharmacist-in-the-loop.
- No autonomous prescribing or substitution.
- Clinical content governance and update SLA.
- Insurance sandbox / payer certification.

## Release 5 — Customer, delivery and B2B (P2)

**Scope**
- Delivery order and courier dispatch.
- Customer communication with consent and opt-out.
- Branch-aware e-commerce catalogue.
- B2B price lists, credit limits, representatives, collections and returns.
- Loyalty campaigns and consent-aware segmentation.

**Exit gates**
- Order/payment/refund/settlement reconciles.
- Prescription-only products respect local rules.
- Customer privacy and consent requirements tested.
- No duplicate loyalty credit on retry.

## Release 6 — Decision intelligence (P2)

**Scope**
- Owner dashboard and branch comparisons.
- Forecasting and anomaly detection.
- Read-only Arabic/English natural-language analytics.
- Source-linked explanations and drill-down.
- AI invoice OCR to draft purchase documents.
- Human approval for every financial or stock-impacting action.

**Exit gates**
- Role/branch permissions applied before data retrieval.
- No model access to secrets or unrestricted SQL.
- Evaluation dataset and error thresholds defined.
- All generated answers link to source records and show uncertainty.

## Architecture principles

1. Preserve existing domain logic; add bounded modules and adapters.
2. Keep sales completion independent of external authority availability.
3. Use transactional outbox/inbox patterns for integrations.
4. Use stable operation IDs and idempotent handlers.
5. Treat stock as a ledger of movements; do not overwrite quantities without traceable movement.
6. Separate country compliance from core POS and inventory.
7. Separate drug identity from supplier catalogue / commercial offer.
8. Keep AI read-only by default.
9. Require explicit human approval for purchases, price changes, stock adjustments and clinical overrides.
10. Version APIs and retain backward compatibility.

## Release planning template

Each implementation issue must state:
- user and business outcome;
- exact existing route/component/schema affected;
- non-goals and protected flows;
- data impact and migration plan;
- API and permission changes;
- offline and idempotency impact;
- test plan and acceptance evidence;
- rollback strategy;
- owner and release target.

## Success metrics

| Metric | Definition |
|---|---|
| Offline sale completion | Successful local sales / attempted offline sales |
| Sync integrity | Duplicate or lost operations (target: zero) |
| Sync recovery time | Time from connectivity restored to queue drained |
| Conflict rate | Conflicts / synced operations, segmented by reason |
| Restore success | Successful clean restores / scheduled rehearsals |
| Stock accuracy | Sampled physical quantity vs system quantity |
| Expiry loss | Expired write-off value / cost of goods |
| Stock-out rate | Demand events unavailable / total demand events |
| Forecast quality | WAPE or appropriate metric by category |
| Purchase savings | Comparable net landed cost improvement |
| Checkout latency | Barcode-to-cart and payment completion p50/p95 |
| Integration health | Queued, failed, reconciled and acknowledged events |

Targets must be baselined from actual usage before numeric goals are committed.
