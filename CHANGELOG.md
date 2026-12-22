## 1.5.0-alpha.1 — Arabic pharmaceutical system engineering guide

- Added a comprehensive Arabic engineering guide to Egypt's pharmaceutical ecosystem and medicine lifecycle.
- Documented regulator and market participants, product and pack identities, batch-level inventory, pharmacy workflows, regulatory controls, track-and-trace concepts, database entities, API boundaries, AI use cases and a phased implementation roadmap.
- Added official EDA references and linked the Arabic guide alongside the existing English guide and Egyptian catalogue research report.
- Documentation-only change; no application code, database schema, production data or deployment was changed.

## 1.4.0-alpha.1 — Egyptian pharmacy reference catalogue

- Added a separate searchable Egyptian product reference catalogue and bilingual workspace.
- Added a pinned, idempotent CC BY 4.0 dataset importer for 27,617 reference records.
- Added ingredient, manufacturer, category, product type, registration number, regulatory status, dispensing class and source-catalogue metadata to product records.
- Added guarded import into the product register; imported entries remain disabled, unpriced and without stock/batches until pharmacist and EDA review.
- Added a market research and data-quality report with source attribution.
- No production database migration or catalogue import was run from this change; deployment and DB credentials are not available in this GitHub-only execution.

## 1.3.0-alpha.7 — Role-aware stock visibility

- Scoped product-register stock totals and product price branch selectors to the signed-in user's branch unless the user is the owner.
- Scoped stock summary cards and receiving branch selectors to the user's permitted branch, while preserving owner-wide visibility.
- Clarified that the dashboard expiry alert includes both near-expiry and already-expired batches.
- Removed the static decorative KPI progress strip so the dashboard does not imply an unmeasured percentage.
- Read-only query and presentation changes; no database writes, migrations, or API contract changes.

## 1.3.0-alpha.6 — Bilingual POS and print experience

- POS receipt preview, HTML print, and raster print now use the selected language's receipt header, footer, and branch name.
- Print-queue branch labels now respect Arabic or English.
- Purchase and transfer receiving dialogs display product names in the active locale using existing bilingual product fields.
- Additive `name_en` fields were included in purchase/transfer detail read responses for bilingual dialogs; request payloads, sale calculations, stock movement behavior, printing payload formats, and schema remain unchanged.

## 1.3.0-alpha.5 — Bilingual operational registers

- Displayed product and branch names in the selected language across dashboard, product, stock, purchase, receiving, transfer, shift, and user workspaces.
- Kept the alternate product name visible in the product register for quick cross-language identification.
- Localized branch labels and payment method labels in operational reports.
- Changed transfer receipt eligibility to compare the stable destination branch ID rather than a translated branch name.
- No schema migrations, database writes, or API contract changes.

## 1.3.0-alpha.4 — Live dashboard intelligence

- Replaced the misleading demo-data banner with a bilingual live-data description on the Today dashboard.
- Added a seven-day sales trend sourced from non-void sales records and scoped to the signed-in user's branch.
- Added a payment-method mix sourced from recorded sale payment rows, with proportional visualization and totals.
- Kept all dashboard metrics query-backed; no fixture data, schema changes, migrations, or API contract changes.

## 1.3.0-alpha.3 — Dashboard and transaction workspace polish

- Fixed the Today dashboard payment aggregation by grouping payment rows per sale before joining, preventing multi-tender receipts from multiplying the displayed sales total and receipt count.
- Improved the recent-sales table with explicit headings, offline/complete states, and a direct route to the full sales register.
- Added consistent register framing and empty states to sales and returns history.
- Added dedicated purchase and transfer navigation icons and a neutral unknown-icon fallback.
- Arabic and English labels remain locale-aware; no schema, API, or production data changes.

## 1.3.0-alpha.2 — Operations workspace refinement

- Refined purchase and inter-branch transfer workspaces with consistent section hierarchy, responsive table containers, empty states, accessible status feedback, and theme-aware receiving dialogs.
- Improved shift history framing and responsive table presentation without changing operational queries, permissions, or API behavior.
- Presentation-layer changes only; no database schema, production records, or API contracts changed.

## 1.3.0-alpha.1 — Premium interface foundation

- Rebuilt the responsive application shell with a role-aware sidebar, sticky top bar, and mobile quick navigation.
- Added persisted light/dark theme switching while preserving Arabic RTL and English LTR behavior.
- Introduced shared styling for cards, KPI tiles, page headers, tables, form controls, badges, empty states, focus states, and restrained motion.
- Refined the POS workstation with a responsive product grid, elevated checkout panel, and clearer total/payment hierarchy.
- Expanded the shared icon set and added reduced-motion support.
- Presentation-layer changes only; no database schema, production records, or API contracts changed.

# Changelog

## 1.2.0-alpha.3

- Preserve rejected offline returns in the local queue as conflicts instead of deleting them on client or authorization errors.
- Include queued returns in offline pending counters and sync results.
- Enforce shift permission and non-negative finite cash validation on online and offline shift endpoints.

## 1.2.0-alpha.2

- Authenticated idempotent sync endpoint applies offline shift open/close operations in a database transaction.
- POS can queue shift opening and closing locally and sync the operation after reconnect.
- Pending operation queue is flushed after queued sales, preserving offline-created shift dependencies.

## 1.2.0-alpha.1

- IndexedDB v2 additive upgrade with a dedicated durable business-operation outbox.
- Stable per-device identity and transactionally allocated per-device sequence numbers.
- Persistent browser storage request and persistence status helper.
- Added an implementation record that explicitly marks server sync and offline shift UI integration as pending.

## 1.1.0

- Branch transfers: send from one branch, confirm receipt at the other, discrepancy kept on the record.
- Suppliers and purchase orders with receiving against the order; every received line produces a batch and a movement.
- ESC/POS printing: rasterised Arabic receipt, print queue that survives a printer being off, WebUSB delivery, reprint with a logged reason.
- Hard constraints enforced: no sale without an open shift (a shift opened offline travels with the first sale), expired batches are never sold and are shown as expired, sales carry the device id.

## 1.0.0

- Offline-first till: sales written to IndexedDB, synced by client id, proven with a network-off test.
- Batch and expiry tracking with first-expiry-first-out allocation on both device and server.
- Per-branch prices and stock; stock receiving with batch, expiry, cost and supplier.
- Returns with batch restocking and partial refunds.
- Shifts with opening cash, expected cash, counted cash and variance.
- 80mm receipt layout, browser printing, receipt reprint page.
- Server-side RBAC for owner / branch manager / cashier, audit log, login throttling.
- Arabic RTL interface with an English switch, EGP formatting with Western digits.
- Reports: takings per branch, payment mix, best sellers, shifts, expiry, sync conflicts.
