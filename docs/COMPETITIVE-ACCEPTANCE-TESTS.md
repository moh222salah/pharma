# Competitive Acceptance Tests

**Purpose:** compare Pharma and competitor products using identical, reproducible workflows.  
**Data:** synthetic products, customers, suppliers and transactions only.  
**Rule:** no destructive test against production.

## 1. Test environment and evidence

Record:
- product / vendor / edition / version / country;
- demo tenant and date;
- device, OS, browser and network conditions;
- user role and permissions;
- seeded synthetic dataset identifier;
- expected and actual results;
- duration (p50 / p95 where measurable);
- screenshot / screen recording / exported report;
- defect ID and retest result.

Do not store credentials or personal patient data in this report.

## 2. Standard synthetic dataset

- 3 branches: BR-A, BR-B, BR-C.
- 1 central warehouse: WH-01.
- 2 cashier users, 1 pharmacist, 1 branch manager, 1 owner, 1 storekeeper.
- 50 synthetic products across OTC, prescription, cosmetics and supplements.
- Include Arabic and English names, duplicate-like names, missing barcode, multiple GTINs, different strengths/forms.
- Each stock-bearing product has at least two batches: one near expiry and one later expiry.
- Include one expired batch, one recalled batch and one batch with unknown expiry.
- 3 suppliers with different price, bonus, lead time, payment terms and minimum order.
- 10 customers: cash, credit, company-contract and loyalty examples.

No real medicine may be used to test clinical decision support without qualified review and licensed data.

## 3. Test cases

### POS-001 — Barcode checkout
**Steps:** scan valid barcode; scan same barcode twice; edit quantity; add a manual item; apply permitted discount; split payment; complete sale.  
**Pass:** correct line quantities, tax, discount, total and tender allocation; one sale record; receipt matches ledger.

### POS-002 — Search quality
**Steps:** search Arabic exact, English exact, partial string, typo, phonetic spelling and barcode.  
**Pass:** relevant result ordering; no wrong strength/form silently selected; keyboard-only flow works.

### INV-001 — FEFO
**Steps:** sell quantity spanning two valid batches with different expiry dates.  
**Pass:** nearest valid expiry consumed first; batch quantities and stock movements reconcile.

### INV-002 — Expired / recalled block
**Steps:** attempt to sell expired and recalled stock.  
**Pass:** server refuses or applies legally approved quarantine rule; reason visible and audited.

### INV-003 — Branch availability
**Steps:** search product from BR-A and inspect all branches.  
**Pass:** sellable, expired and nearest expiry shown separately; inactive branch hidden; permissions enforced.

### PUR-001 — Partial purchase receiving
**Steps:** create PO, receive part of a line with batch/expiry, receive remainder in a second event.  
**Pass:** PO state correct; each receipt creates movement and batch; supplier balance reconciles.

### PUR-002 — Supplier quote comparison
**Steps:** compare three offers with bonus, discount, freight, payment terms, expiry and lead time.  
**Pass:** normalized net landed cost shown with calculation; recommendation explainable; no PO submitted without approval.

### TRF-001 — Transfer with discrepancy
**Steps:** dispatch batch quantity, receive lower quantity, record damaged/missing difference.  
**Pass:** in-transit and received quantities distinct; discrepancy preserved; both branches reconcile.

### RET-001 — Return to original batch
**Steps:** sell from multiple batches; return part of line; retry same return request.  
**Pass:** correct originating batch restored once; refund/tender and audit reconcile.

### OFF-001 — Offline sale
**Steps:** load catalogue online; disconnect; sell; print receipt; restart browser; reconnect.  
**Pass:** sale remains visible and queued; exactly one server sale after sync; no data loss.

### OFF-002 — Sync idempotency
**Steps:** allow server commit but interrupt client response; retry identical operation.  
**Pass:** one sale only; duplicate acknowledgement returned; client removes queue item only after acknowledgement.

### OFF-003 — Concurrent devices
**Steps:** two devices sell the last available unit offline; reconnect both in different orders.  
**Pass:** both physical sales recorded according to policy; conflict visible; no silent negative-stock correction; resolution audited.

### OFF-004 — Offline capability boundaries
**Steps:** attempt purchase, transfer, stock adjustment, user administration and shift close with network unavailable.  
**Pass:** each action is clearly supported, queued, read-only or blocked; no false success or hidden local-only state.

### FIN-001 — Cash close
**Steps:** open shift, process cash/card/wallet/split tenders, expenses and refund, count denominations and close.  
**Pass:** expected cash, counted cash, variance and all tender totals reconcile.

### FIN-002 — General ledger
**Steps:** post sale, refund, purchase, stock adjustment and expense.  
**Pass:** debits equal credits; branch trial balance reconciles to source events. Mark NOT APPLICABLE until GL exists.

### SEC-001 — Role and branch isolation
**Steps:** attempt direct API access to another branch and owner-only exports as cashier/storekeeper.  
**Pass:** server returns denied response; no data leakage in body, count or timing beyond approved policy.

### SEC-002 — Audit integrity
**Steps:** perform sale, void, permission change, export and integration retry; attempt to alter audit row through application.  
**Pass:** actor, timestamp, entity and before/after details retained; unauthorized modification blocked and tampering detectable.

### BAK-001 — Clean restore
**Steps:** restore encrypted backup into isolated compatible PostgreSQL; compare schema, counts, hashes and invariants.  
**Pass:** application starts against restored copy; sample sales, batches, users (without password export), shifts and audit entries reconcile.

### REG-001 — ETA / EDA integration
**Steps:** run authority-approved sandbox cases: valid, invalid, timeout, duplicate, retry, correction and reconciliation.  
**Pass:** external status and reference are stored; sale remains committed during outage; no sandbox result is shown as production-compliant.

### UX-001 — Device and accessibility
**Steps:** run 390px mobile, tablet and 1440px desktop; keyboard navigation; Arabic RTL and English LTR; light/dark.  
**Pass:** no horizontal overflow, critical controls have accessible labels and usable touch targets, no console errors.

## 4. Scorecard

For each test use:
- 0 = failed / absent;
- 1 = manual workaround;
- 2 = partial;
- 3 = pass basic;
- 4 = pass with automation, audit and recovery;
- 5 = pass plus measured differentiated performance.

Attach evidence before assigning score. A feature's marketing description is not test evidence.

## 5. Pharma release gate

- All P0 tests pass on exact candidate commit.
- No existing baseline test regresses.
- No duplicate/lost financial or stock operation.
- Permission tests pass for every affected route.
- Any migration has backup, restore and rollback evidence.
- Regulatory claims match authority acknowledgements.
- Tests not run are marked NOT RUN.
