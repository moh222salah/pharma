# Pharma Competitive Feature Matrix

**Baseline:** `main` at `88640d9f0fb42357da6e9204a403de0789b67252`  
**Assessment date:** 2027-01-01  
**Assessment type:** source inspection and documentation review; not a production runtime certification.

## 1. Status legend

- **Implemented (source):** a corresponding implementation was located in the current repository.
- **Partial:** some workflow exists, but the complete capability is not proven or is explicitly limited.
- **Not evidenced:** no sufficient implementation evidence was established in the inspected source. This is not proof that no UI or hidden implementation exists.
- **External dependency:** requires credentials, authority approval, vendor API or legal onboarding.
- **Not applicable / market-specific:** must be decided per country and pharmacy business model.

Competitor columns refer to publicly advertised capabilities. “Official” means a vendor page currently advertises it, not that Pharma has independently tested it.

## 2. Detailed matrix

| Capability | Pharma baseline | Pharma evidence / gap | Egypt benchmark | MENA benchmark | Target acceptance |
|---|---|---|---|---|---|
| Barcode POS | Implemented (source) | POS and scan paths documented; regression tests required | PharmaFly, B-Connect | iCare / regional POS | Barcode-to-cart p95 measured; duplicate scans handled |
| Multi-tender payments | Implemented (source) | Payment methods and cash flows in codebase | B-Connect | ERP/POS suites | Cash, card, wallet and split tender reconcile exactly |
| Arabic / English, RTL / LTR | Implemented (source) | Existing bilingual UI | Local products | Regional suites | All routes, printouts and errors covered by i18n scan |
| Receipt / ESC-POS | Implemented (source) | 80mm print path documented | PharmaFly, B-Connect | POS suites | Browser, ESC/POS and queued print jobs produce same totals |
| Batch-level inventory | Implemented (source) | batches per branch, batch number, expiry, quantity, cost | PharmaFly, B-Connect | iCare | Every movement retains batch provenance |
| FEFO sale allocation | Implemented (source) | server-side nearest-expiry allocation documented | PharmaFly / B-Connect | iCare | Expired batch blocked server-side; FEFO edge tests pass |
| Returns to originating batch | Implemented (source) | original batch restoration documented | Pharmacy POS | Regional POS | Full/partial return and repeated request are idempotent |
| Expiry / low-stock alerts | Implemented (source) | notification API counts low stock, expiry and out-of-stock | PharmaFly | ODEX / iCare | Thresholds configurable; false positives and time zone tested |
| Cross-branch availability | Implemented (source) | `/api/availability` returns branch-level sellable/expired stock | B-Connect, PharmaFly | iCare | Branch scope, expiry exclusion and stock freshness tested |
| Purchase orders and receiving | Implemented (source) | PO receipt creates batch and stock movement | PharmaFly, B-Connect | iCare | Partial/full receive, supplier invoice and batch validation |
| Branch transfers | Implemented (source) | dispatch and destination receipt separate; discrepancy retained | B-Connect | iCare | In-transit state, shortage, damage and reversal audited |
| Offline POS | Implemented (source) | IndexedDB catalogue/outbox, service-worker shell, local sale queue | Dose / other offline products (demo needed) | Regional systems (demo needed) | Offline sale, restart, reconnect, duplicate push and conflict tests pass |
| Offline returns | Partial / source exists | IndexedDB returns and sync envelope exist; full scenario coverage must be verified | Demo needed | Demo needed | Offline return, original sale/batch validation and idempotent sync |
| Offline purchasing | Not evidenced | Management screens expect network per README | Demo needed | Demo needed | Only implement if safe conflict model and business demand approved |
| Offline stock adjustment | Not evidenced | Do not assume management CRUD is offline | Demo needed | Demo needed | Conflict-safe ledger operation, approval and audit |
| Offline transfers | Not evidenced | Server workflow exists; offline workflow not established | B-Connect | iCare | Outbound/inbound events queue safely and never create negative phantom stock |
| Device identity / ordered sync | Implemented (source) | device id, sequence and op id exist | Vendor demo | Vendor demo | Multi-device ordering, replay, clock drift and device replacement tests |
| Sync conflict handling | Implemented (source) | conflict rows / human resolution documented | Vendor demo | Vendor demo | No silent overwrite; resolution records actor and before/after values |
| Backup export | Implemented (source) | owner-only repeatable-read JSONL gzip export | Vendor demo | Vendor demo | Restore to clean compatible PostgreSQL and verify counts + hashes |
| Verified full restore | Partial | Security review says clean-server restore not yet proven | Vendor demo | Vendor demo | Successful restore rehearsal with documented RPO/RTO |
| Audit log | Implemented (source) | action/entity/actor log; immutable DB guarantee not established | SofTech / B-Connect | enterprise ERP | Append-only enforcement, tamper evidence and retention policy |
| RBAC / branch scope | Implemented (source) | route checks and permission matrix documented | SofTech / B-Connect | iCare | Negative tests for every role × API × branch |
| ETA e-invoice / e-receipt | Partial / external dependency | queue + sandbox; live adapter refuses without credentials | PharmaFly Cloud Pro | country adapter model | ETA sandbox certification then production evidence; no fake success |
| EDA DataMatrix / track & trace | Partial / external dependency | tracking queue exists; live authority adapter/config not proven | PharmaFly Cloud Pro | SFDA/RSD equivalents | Official API onboarding, serial/lot lifecycle, retries and reconciliation |
| Drug master catalogue | Not evidenced as governed master | Products exist; comprehensive Egyptian registered medicine data/provenance not proven | PharmaFly, Amedra / Dose candidates | regional drug databases | Versioned source, registration status, GTIN, ingredient, form, strength, pack |
| Drug alternatives | Not evidenced | No validated therapeutic substitution engine proven | dawaTech / Dose candidates | clinical databases | Ingredient + strength + form + route match; pharmacist approval |
| Drug interactions | Not evidenced | No clinical knowledge base proven | Vendor demo | PioneerRx / PrimeRx reference | Licensed, versioned source; severity, references, review and override audit |
| Prescription workflow | Partial | prescription entities/feature mentioned; full e-prescription lifecycle not proven | PharmaFly / Elnozom | PioneerRx / PrimeRx | Capture, validation, dispense, partial fill, refill and retention rules |
| Controlled medicine register | Implemented (source) | controlled register migration and code paths exist | Local vendor demo | Country-specific | Legally compliant fields, restricted permissions and immutable audit |
| Customer accounts / credit | Implemented (source) | customer ledger and credit operations documented | PharmaFly / B-Connect | regional POS | Aging, credit limits, settlement and statement reconciliation |
| Loyalty | Implemented (source) | loyalty migration and arithmetic tests exist | B-Connect / PharmaFly | regional products | Points ledger, reversals, expiry and campaign consent |
| Supplier comparison | Not evidenced | supplier purchasing exists; normalized quote comparison not proven | DawaaBank candidate | Aumet candidate | Landed unit cost, bonus, terms, availability and lead time comparison |
| Demand forecasting | Partial / not evidenced as predictive model | notifications/min-stock are not AI forecasting | PharmaFly shortages | Aumet / enterprise ERP | Backtested forecasts, confidence interval and explainable reorder proposal |
| General ledger | Not evidenced as full GL | Cash/customer ledgers do not prove double-entry accounting | SofTech | iCare / enterprise ERP | Balanced journals, period close, trial balance and audit |
| AP / supplier settlement | Partial | supplier/purchase workflow exists; full AP aging and reconciliation not proven | SofTech / PharmaSyst candidates | iCare | Invoice, credit note, payment, aging and statement match |
| Branch P&L / consolidated finance | Not evidenced as full accounting | reports exist; consolidated accounting proof required | SofTech | iCare | Reconciled P&L by branch and consolidated group |
| Insurance claims | Not evidenced | no insurer authorization/claim lifecycle proven | Amedra / PharmacyPlus candidates | NPHIES / payer systems | Eligibility, authorization, claim, rejection, resubmission and remittance |
| Delivery / courier | Not evidenced | no complete dispatch/route/proof-of-delivery flow proven | Elnozom / PharmaFly | regional platforms | Order, assignment, tracking, delivery proof, COD reconciliation |
| B2B / wholesale | Not evidenced | no full wholesale price/credit/rep workflow proven | PharmaFly Pro roadmap | DawaaBank candidate | Customer tiers, price lists, credit, reps, returns and collections |
| E-commerce | Not evidenced | no full catalogue/order/payment lifecycle proven | PharmaFly / dawaTech | regional platforms | Branch-aware availability, prescription restrictions, order state and refunds |
| AI assistant | Not evidenced as production capability | no safe, permission-scoped analytics agent proven | PharmaFly Cloud Pro advertises AI | global reference systems | Read-only tools, row-level permission enforcement, citations to source records |
| AI invoice OCR | Not evidenced | no verified OCR-to-draft workflow | PharmaSync candidate | enterprise OCR | Confidence scores, human review, no auto-post without approval |
| Desktop install | PWA / desktop direction documented | confirm packaging, update, signing and OS matrix separately | PharmaFly Windows | regional apps | Signed installer, auto-update rollback, offline launch and data protection |
| Security / 2FA | Partial | SECURITY.md lists no 2FA; other open controls documented | Vendor demo | enterprise systems | MFA, session revocation, shared rate limit, CSP reporting and security tests |
| Data portability | Partial | backup/export exists; full import/migration workflow not proven | Vendor demo | vendor demo | Documented exports, import preview, validation, rollback and no lock-in |
| API / webhooks | Partial | internal APIs and integration queue exist; public partner API not proven | PharmaFly Cloud Pro | Aumet | Versioned API, scopes, rate limits, webhook signatures and audit |

## 3. Important interpretation

- “Implemented (source)” is not a guarantee of production quality. It means code/documentation was located.
- “Partial” must be split into exact missing acceptance criteria before development.
- “Not evidenced” requires a focused code search and route/UI audit before being declared absent.
- Competitor features must be confirmed per product edition and geography.
- Regulatory integrations require official technical specifications, credentials and acceptance evidence.

## 4. Required next audit

For each row, attach:
1. exact route/component/service file;
2. API contract and authorization permission;
3. schema/table ownership;
4. unit / integration / E2E test;
5. screenshot or recorded test result;
6. status owner and target release.

## 5. No-regression rule

Do not replace an existing feature to satisfy a matrix row. Add a capability behind a separately testable module or adapter. Every change must preserve existing routes, API response contracts, data semantics, and offline replay compatibility.
