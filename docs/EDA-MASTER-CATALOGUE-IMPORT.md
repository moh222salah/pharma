# EDA-approved master catalogue import

The Egyptian Drug Authority (EDA) describes the Egyptian Drug Database as its search tool for valid registered pharmaceutical products. Public search may require CAPTCHA; Pharma Data Hub is a company-facing workflow for GTIN and package data. Third-party datasets and retail price directories do not prove current regulatory registration.

Official references:
- EDA registered-products search: https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx
- EDA EDDB search mechanism: https://edaegypt.gov.eg/
- EDA Pharma Data Hub announcement: https://www.edaegypt.gov.eg/

## Import
1. Obtain an export from the EDA registered-products registry through an authorized workflow and preserve its retrieval date.
2. Include an explicit registration-status column. The importer rejects files without it.
3. Run `npm run db:migrate`.
4. Run `DATABASE_URL=... node scripts/import-eda-catalogue.mjs ./data/eda-approved-drugs.xlsx`.
5. Review the JSON report and import provenance.

The importer reads the first XLSX/CSV worksheet, maps common Arabic and English headers, and imports only rows explicitly marked valid/registered/approved. Unknown, pending, cancelled, suspended, and blank statuses are excluded. Confirm the status vocabulary against the exact export before production.

## Shared catalogue and stock safety
- One global `products` record is shared by all branches.
- Each active non-test branch receives a `branch_product_stock_targets` target (default 100).
- Target quantity is a planning target, not physical inventory.
- No batches, stock movements, supplier receipts, costs, or branch selling prices are created.
- Actual on-hand stock must be recorded from a real supplier invoice/receipt with actual batch and expiry data.
- GTINs are stored only after check-digit validation; missing/invalid GTINs remain unverified.
- Market retail prices are stored as reference prices, never copied into branch selling prices.

## Existing public datasets reviewed
- `mahmoudfalous/eg-drugs` advertises 27,617+ records with prices and barcodes, but does not establish a current EDA-valid status for every row.
- `karem505/egyptian-drug-database` advertises 25,070 records; its published schema does not show per-row GTIN or current EDA registration status.
- Existing Adwya snapshots in this repository are price/listing snapshots, not the complete national EDA registry. The 224-row additions file has no barcode field and includes cancelled products.
These sources are candidates for enrichment only, not approved-only import.

## Verification
Confirm the source file and date; explicit approval status; GTIN checksum; duplicate GTINs; rejected rows; sample records against EDA and physical packs. Confirm catalogue visibility across branches while on-hand stock remains zero until a real receipt.
