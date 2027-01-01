# Pharma Competitive Intelligence — Egypt & MENA

**Research cut-off:** 2027-01-01  
**Repository baseline reviewed:** `main` at `88640d9f0fb42357da6e9204a403de0789b67252`  
**Purpose:** evidence-led competitor landscape for product strategy. This is desk research, not a claim that every vendor or feature has been independently tested.

## 1. Executive position

Pharma should compete as an **offline-capable pharmacy operating platform** for Egypt first, with a country-adapter architecture for MENA expansion. It should not attempt to win by accumulating menu items. The differentiators worth proving are:

1. reliable local-first selling and conflict-safe synchronization;
2. batch-level stock integrity, FEFO, recall traceability and branch availability;
3. Egyptian medicine catalogue quality and safe alternative discovery;
4. procurement decisions based on real sales, lead time, supplier offers and expiry risk;
5. verified Egyptian Tax Authority (ETA) and Egyptian Drug Authority (EDA) integrations;
6. auditable multi-branch finance and operational intelligence;
7. secure, maintainable integrations and measurable service reliability.

## 2. Evidence rules

Every competitor claim must be tagged internally as one of:

- **Officially advertised:** vendor's own current product page says the capability exists.
- **Vendor-reported metric:** vendor publishes a number; not independently audited.
- **Demo verified:** observed in a dated vendor demonstration with test case and evidence.
- **Contract / integration verified:** confirmed in contract, API specification, sandbox or production evidence.
- **Unknown:** no adequate evidence. Never convert unknown into “not supported”.

Product editions matter. A feature advertised for a cloud edition must not be attributed to a legacy desktop edition. “Coming soon” is not “available now”.

## 3. Egyptian competitor landscape

| Vendor / product | Market fit and publicly advertised strengths | Evidence status | What Pharma should benchmark |
|---|---|---|---|
| **PharmaFly Classic / Pro / Cloud Pro** | Egyptian pharmacy software. Public pages describe barcode sales, stock value, expiry and shortages; Cloud Pro describes connected branches, mobile monitoring, AI assistant/API, ETA e-receipts/e-invoices and EDA DataMatrix track & trace. Pro is described as planned for 2027, so do not treat it as generally available until confirmed. | Official product pages; edition-specific claims | Shortage recommendations, phonetic drug search, owner mobile view, ETA/EDA workflows, supplier and wholesale workflows, API quality. |
| **B-Connect ePlus / eChain** | ePlus targets individual pharmacies; eChain targets chains and central warehouses. Current vendor page advertises barcode checkout, batch/expiry control, automated warehouse dispatch, branch synchronization, supplier reordering, customer accounts/debt and loyalty. | Official product page. Vendor-published scale metrics are not independently audited. | Central warehouse replenishment, real-time chain operations, high-throughput checkout, supplier workflow and support model. |
| **SofTech Smart Business** | Egyptian ERP/POS suite positioned for pharmacies, labs, clinics and retail; vendor page advertises multi-branch control, stock movement, low-stock alerts, delivery tracking and integrations. | Official product page; pharmacy-specific workflow depth needs demo | ERP breadth, consolidated reporting, finance/HR integration, delivery workflow and branch governance. |
| **E-Stock** | Identified in Egyptian pharmacy-software market research and prior user brief. Public, current, authoritative technical documentation was not established in this pass. | Demo / vendor documentation required | Checkout speed, catalogue search, stock/expiry, reports, supplier/customer accounts, offline behavior and migration. |
| **PharmaSyst** | Candidate Egyptian pharmacy system identified for evaluation. Current authoritative product specification and edition availability need confirmation. | Demo / vendor documentation required | End-to-end purchase-to-stock, accounting depth, HR, multi-branch and offline behavior. |
| **EasyPharm** | Candidate local pharmacy package identified for evaluation. Current authoritative feature specification needs confirmation. | Demo / vendor documentation required | POS, returns, expenses, customer debt, supplier statements and profit calculation. |
| **Elnozom / PharmaLink** | Candidate pharmacy operations and delivery workflow product identified for evaluation. Current authoritative product specification needs confirmation. | Demo / vendor documentation required | Call-center / delivery order lifecycle, dispatcher and courier workflow, customer communication. |
| **DawaaBank** | Candidate platform identified in market research. Product editions, supported country integrations and live feature availability require a current vendor demo. | Demo / vendor documentation required | Offline operations, supplier offers, B2B, loyalty and automatic purchasing recommendations. |
| **Dose** | Candidate pharmacy platform identified in market research. Current product owner, edition and exact offline/mobile scope require confirmation. | Demo / vendor documentation required | Desktop/mobile continuity, drug directory, branch visibility and data portability. |
| **PharmaSync** | Candidate product identified in market research. Current product owner, edition and AI / messaging scope require confirmation. | Demo / vendor documentation required | OCR invoice intake, CRM, messaging consent, branch sync and offline recovery. |
| **Amedra** | Candidate product identified in market research. Current authoritative specification and drug catalogue provenance require confirmation. | Demo / vendor documentation required | Egyptian drug directory, insurance, alternative lookup and e-commerce. |
| **PharmacyPlus** | Candidate regional product identified in market research. Exact vendor, edition and country-specific availability need validation before scoring. | Identity / demo verification required | Cloud + local continuity, batch/expiry, chain reporting and clinical workflow. |

### Official sources reviewed

- PharmaFly: https://pharmafly.com/en
- PharmaFly Cloud Pro: https://pharmafly.com/cloud-pro
- PharmaFly Pro (availability notice): https://pharmafly.com/pro
- B-Connect POS solutions: https://www.bconnect-egypt.com/pages/pos.html
- B-Connect company and product overview: https://www.bconnect-egypt.com/
- CompuScope / SofTech Smart Business: https://compuscope.net/pricing

The B-Connect website currently describes ePlus and eChain and publishes operational scale metrics. Those metrics are vendor statements, not independently verified market-share figures.

## 4. MENA / Gulf competitor set

These are relevant candidates for structured regional benchmarking. Do not infer current feature parity or regulatory certification from a product name alone.

| Product / vendor | Market / evaluation focus | Evidence required before scoring |
|---|---|---|
| **iCare Plus / NITCO** | Saudi pharmacy and medical-store operations | Current product brochure, NPHIES / SFDA / RSD scope, ZATCA certification/production evidence, batch traceability and accounting demo |
| **ODEX Pharma** | Saudi pharmacy operations | Current release, SFDA/RSD integration proof, chain controls, financial posting and support SLA |
| **Aumet** | Regional pharmacy / healthcare supply ecosystem | Exact product module, supported countries, live customer workflow, API and integration documentation |
| **Regional ERP / POS providers** | UAE, Jordan, KSA and wider MENA | Confirm legal entity, product name, country deployment and pharmacy-specific workflows before adding as a scored competitor |

A country must be assessed independently. Egypt ETA/EDA, Saudi ZATCA/SFDA/RSD/NPHIES and other national systems are not interchangeable.

## 5. Global reference products

Use these as workflow and product-design references, not as direct Egypt-market competitors:

- **PioneerRx** — pharmacy workflow, patient services, adherence and business reporting.
- **PrimeRx** — pharmacy management, prescription and insurance-oriented workflows.
- **McKesson EnterpriseRx** — enterprise pharmacy operations and integrations.
- **BestRx** — independent pharmacy workflow and dispensing operations.
- **Cegedim** — healthcare information systems and interoperability reference.

For each, obtain a current vendor demo and confirm the country-specific product edition. US prescription, payer and claims workflows must not be copied into Egypt without legal and operational adaptation.

## 6. Competitor demonstration protocol

Run the same scripted test against each vendor, with synthetic data only:

1. Scan a known barcode and an unknown barcode.
2. Search by Arabic spelling, English spelling, partial name and phonetic approximation.
3. Sell a multi-line basket with mixed payment methods.
4. Attempt sale of expired and near-expiry batches.
5. Return one item and verify original batch restoration.
6. Receive a purchase order with partial quantity and a batch/expiry.
7. Dispatch and receive a branch transfer with a shortage discrepancy.
8. Disconnect network, sell, close/reopen till, reconnect and retry sync.
9. Repeat the same sync request and prove no duplicate transaction.
10. Generate supplier statement, daily close, branch P&L and stock valuation.
11. Demonstrate audit log, role denial and owner-only export.
12. Export catalogue, customers, suppliers and stock; document portability and fees.
13. Demonstrate ETA/EDA or local equivalent in sandbox and production, separately.
14. Measure cold start, barcode-to-line latency, sync recovery and support response.

Record version, date, edition, country, test data, screenshots/video, observed result and vendor representative. Do not use real patient/customer data.

## 7. Competitive scoring model

Score each capability from 0 to 5:

- 0 = absent and confirmed by demo/documentation;
- 1 = manual workaround;
- 2 = partial / limited;
- 3 = complete basic workflow;
- 4 = automated, auditable and robust;
- 5 = differentiated, measured and independently verified.

Apply weights:

| Dimension | Weight |
|---|---:|
| POS and dispensing workflow | 10% |
| Catalogue and medicine intelligence | 10% |
| Inventory, batch, FEFO and recall | 15% |
| Procurement and suppliers | 10% |
| Multi-branch and warehouse | 10% |
| Offline reliability and synchronization | 15% |
| Accounting and financial control | 10% |
| ETA/EDA and country compliance | 10% |
| Security, audit and data portability | 5% |
| UX, accessibility and support | 5% |
| **Total** | **100%** |

A score is not publishable until the evidence column is populated. Do not claim Pharma “beats” a vendor based on feature count alone; require equal test scripts and measured results.

## 8. Strategic conclusion

The highest-value path is not to imitate every competitor. Pharma should establish a measurable lead in **offline resilience + trustworthy batch-level stock + Egyptian drug data + safe procurement intelligence + verified local compliance**, then expand into enterprise accounting, insurance, delivery and MENA adapters.

## 9. Change control

This document is research-only. It does not authorize code changes, migrations, production writes, vendor contact, credential changes or customer-data processing.
