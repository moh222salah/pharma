# Public catalogue candidates and dynamic pricing

## Data reviewed
- `data/catalogue-additions-2026-12-25.json`: 224 source rows; 5 explicitly cancelled entries excluded; no barcode column.
- `data/catalogue-prices-2026-12-24.json`: 396 dated public price-log observations.
- These are public directory snapshots, not an EDA registry export or distributor purchase list. Rows are imported as inactive `candidate` products and require pharmacy review.

## Import
Apply migrations with `npm run db:migrate`, then run `DATABASE_URL=... node scripts/import-public-catalogue.mjs`. The script is idempotent by deterministic SKU, records price observations and creates 100-unit branch planning targets. It does not create stock, batches, movements, supplier receipts, GTINs or POS prices.

## Dynamic pricing
- `product_market_price_history` stores source, URL, date, currency and raw source record.
- `market_price` is a reference observation, not a distributor cost or legally approved retail price.
- `product_prices` remains the final branch POS price and is not overwritten by the importer.
- `branch_pricing_rules` supports manual or cost-plus calculations based on the latest actual received batch cost. Rule default is manual; auto-apply is constrained off.
- `GET /api/pricing/suggestions` returns live cost-plus suggestions for the user's branch.
- `GET/POST /api/pricing/rules` reads/updates the user's branch rule. Configure `mode=cost_plus` and a markup only after owner approval.
- Suggestions are never applied automatically. A pharmacy owner must review them and set the effective price through the existing price control. Applicable Egyptian medicine retail-price restrictions and current EDA prices take precedence over commercial markup.
