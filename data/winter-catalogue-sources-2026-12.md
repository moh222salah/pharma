# Winter catalogue reference set — Egypt — 2026-12-25

Dated seasonal **reference-only** products compiled from publicly visible Egyptian pharmacy listings and the Egyptian Drug Authority (EDA) non-prescription list published in June 2026.

## Dataset

- 111 new product-pack rows after name-based de-duplication against the repository's existing 396-row price snapshot and 224-row catalogue-additions snapshot.
- Covers cold/flu, cough and throat, nasal care, dry-skin and body care, lip care, vitamins/minerals, supplements, clinical nutrition, baby winter care and medical devices.
- No prices, barcodes, batches, expiry dates, suppliers or branch stock quantities are fabricated.
- Every row is `active=false` and `reference_only_unverified`; import does not put the product on sale.
- Retail listing means listed by that pharmacy, not nationwide availability or live stock at a PHARMA branch.
- Only `source_type=eda_otc` rows are cross-referenced to the EDA June 2026 non-prescription list. Other medicine rows need separate EDA and dispensing-status verification.

## Sources

1. EDA — Non-Prescription Medication List, June 2026: https://edaegypt.gov.eg/media/3sahxlf0/%D9%82%D8%A7%D8%A6%D9%85%D8%A9-%D8%A7%D9%84%D8%A3%D8%AF%D9%88%D9%8A%D8%A9-%D8%BA%D9%8A%D8%B1-%D8%A7%D9%84%D9%88%D8%B5%D9%81%D9%8A%D8%A9-%D9%8A%D9%88%D9%86%D9%8A%D9%88-2026_.pdf
2. Dr Germin Pharmacy — Winter Care: https://germinpharmacy.com/winter
3. AlFouad Pharmacies — Dry Skin collection: https://alfouadpharmacies.com/en/collections/dry-skin
4. Tdawi Pharmacies — Vitamins & Supplements: https://app.pharmanto.com/shop/en/c/vitamins
5. Bunny Baby — Winter Essentials: https://www.bunny-baby.com/shop/category/%D8%A7%D9%84%D8%B9%D8%B1%D9%88%D8%B6-%D9%88%D8%A7%D9%84%D9%85%D8%AC%D9%85%D9%88%D8%B9%D8%A7%D8%AA-%D8%A7%D8%B3%D8%A7%D8%B3%D9%8A%D8%A7%D8%AA-%D8%A7%D9%84%D8%B4%D8%AA%D8%A7%D8%A1-322
6. Al Jawaher Pharmacy — Clinical Nutrition: https://aljawaher.online/en/collections/%D8%A7%D9%84%D8%AA%D8%BA%D8%B0%D9%8A%D8%A9

## Import

Run `npm run catalog:winter:export` to generate `data/exports/pharma-winter-catalogue-2026-12.xlsx`. The workbook includes the four required sheets. Prices, opening-stock and branch sheets are header-only. Upload it through the catalogue import screen and run a dry-run first.

A pharmacist/owner must verify the exact product/pack, current EDA registration and prescription/OTC status, tax treatment and supplier pack. Add branch-specific prices and real batch/expiry quantities through the normal receiving process before activation.

## Boundary

This is not a complete national list, a live inventory feed, a price feed or a clinical recommendation. Do not infer a medicine's prescription status, dosage, indication or suitability from this reference catalogue.
