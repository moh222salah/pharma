# Master reference catalogue — Egypt — 2026-12-25

## Inventory of source rows

- 396 rows from the Egyptian price-log snapshot dated 2026-12-22.
- 224 rows from the Egyptian medicine directory snapshot dated 2026-12-25.
- 111 winter-season rows from EDA and public Egyptian pharmacy listings dated 2026-12-25.
- 731 records after exact normalized Arabic/English product-name de-duplication across the three source sets.

- ${eda} winter medicine rows carry an explicit `source_type=eda_otc` tag and link to the EDA June 2026 non-prescription list; all other medicine rows remain unclassified until verified.

## Use and safety

This is a **reference catalogue**, not live stock. Every row is inactive and marked `reference_only_unverified`. No sale prices, branch prices, barcodes, batches, expiry dates, costs, suppliers or stock quantities are included. The source price logs are used for names/categories only; their prices are deliberately not imported as current branch prices.

Before activation, the owner/pharmacist must verify the exact trade name and pack, current EDA registration and dispensing status, product category, tax rate, and local supplier pack. Then enter each branch's real selling price and receive actual batches through the normal receiving workflow. No opening inventory is generated.

## Source sets

1. Egyptian price-log snapshot (observed 2026-12-22): https://adwya.org/price-log
2. Egyptian medicine directory (observed 2026-12-25): https://adwya.org/medicines
3. EDA Non-Prescription Medication List — June 2026: https://edaegypt.gov.eg/media/3sahxlf0/%D9%82%D8%A7%D8%A6%D9%85%D8%A9-%D8%A7%D9%84%D8%A3%D8%AF%D9%88%D9%8A%D8%A9-%D8%BA%D9%8A%D8%B1-%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9-%D9%8A%D9%88%D9%86%D9%8A%D9%88-2026_.pdf
4. Dr Germin Pharmacy Winter Care: https://germinpharmacy.com/winter
5. AlFouad Pharmacies Dry Skin: https://alfouadpharmacies.com/en/collections/dry-skin
6. Tdawi Pharmacies Vitamins & Supplements: https://app.pharmanto.com/shop/en/c/vitamins
7. Bunny Baby Winter Essentials: https://www.bunny-baby.com/
8. Al Jawaher Pharmacy Clinical Nutrition: https://aljawaher.online/en/collections/%D8%A7%D9%84%D8%AA%D8%BA%D8%B0%D9%8A%D8%A9

## Import

Run `npm run catalog:master:export` to generate `data/exports/pharma-master-catalogue-2026-12.xlsx`. It contains 731 product reference rows, all inactive, and four required sheets. Price, batch and branch sheets are header-only. Run `npm run test:catalog:master` and the importer dry-run before committing the workbook.

## Limitations

This is not a complete national register, not a statement of nationwide availability, and not a clinical recommendation. Some source names are bilingual or mixed-script as published; no unsupported translations or pack details are invented.
