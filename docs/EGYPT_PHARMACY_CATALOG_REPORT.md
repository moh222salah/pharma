# Egyptian Pharmacy Market Catalogue — Research & Data Audit

**Prepared:** 22 December 2026  
**Project:** moh222salah/pharma  
**Scope:** medicines, active ingredients, cosmetics, personal care, nutrition, vitamins, baby products and pharmacy supplies.

## Executive summary

The Egyptian pharmacy catalogue is not a single flat list. A robust pharmacy system must separate the commercial product/brand from its active ingredient, pharmaceutical form, pack, manufacturer, regulatory status, pricing, barcode, batch, expiry, branch availability and sale permissions.

The Egyptian Drug Authority (EDA) is the regulatory source of truth for Egyptian registration and dispensing classification. Its Egyptian Drug Database (EDDB) supports searching by trade name, registration number, applicant/company and generic name. The EDA product detail structure includes product type, usage form, shelf life, risk, strength, applicant/manufacturer, registration number/type/date, marketing type, registration expiry, license status, pricing status, storage conditions, generics, packages and attachments.

Official references:
- EDA Egyptian Drug Database: https://eservices.edaegypt.gov.eg/EDASearch/SearchRegDrugs.aspx
- EDA EDDB search mechanism (2024): https://edaegypt.gov.eg/media/ajqiccqc/np-ppma-18-mechanism-of-egyptian-drug-database-eddb-searching-tool.pdf
- EDA OTC and periodic lists: https://www.edaegypt.gov.eg/en/publications-reports-and-eda-in-numbers/eda-publications/periodic-lists/periodic-lists-of-the-central-administration-for-pharmaceutical-care/
- EDA pharmaceutical API lists: https://www.edaegypt.gov.eg/en/publications-reports-and-eda-in-numbers/eda-publications/periodic-lists/periodic-list-of-ca-of-pharmaceutical-product/

## 1. Regulatory and commercial classification

The EDA EDDB search interface distinguishes:
1. Human pharmaceutical products.
2. Biological products.
3. Herbal medicines.
4. Veterinary products.
5. Biocides.
6. Cosmetics.
7. Dietary supplements.
8. Complementary products.

The pharmacy's commercial shelf taxonomy should add operational subcategories without confusing them with EDA regulatory types:

| Commercial family | Useful subcategories |
|---|---|
| Human medicines | Pain/fever, cold/cough, allergy, gastrointestinal, antibiotics, cardiovascular, diabetes/endocrine, respiratory, dermatology, ophthalmology/ENT, neurology/psychiatry, urology, women's health, infectious disease, oncology/specialist |
| Biological | Vaccines, insulin/biological therapies, immunoglobulins and other biological products |
| Herbal / complementary | Registered herbal preparations and complementary products |
| Vitamins & nutrition | Multivitamins, vitamin D, B-complex, vitamin C, iron, calcium, magnesium, zinc, omega-3, probiotics, nutrition products |
| Cosmetics & dermocosmetics | Skin care, acne care, moisturizers, sunscreen, pigmentation, hair care, scalp care, oral care, body care |
| Mother & baby | Infant nutrition, baby skin care, diapers/wipes, maternity and nursing care |
| Medical supplies & devices | Dressings, first aid, masks, thermometers, pressure/glucose monitors and other devices |
| Hygiene & personal care | Oral hygiene, antiseptics, feminine care and daily essentials |

Commercial categories are not permission-to-dispense classifications. OTC / prescription / controlled status must come from current EDA rules and product-specific verification.

## 2. Dataset audit

A third-party public dataset, **mahmoudfalous/eg-drugs**, was reviewed as a broad commercial reference source. Its pinned source revision is **64660b26950a13289d43107a42e4b075bbb73be5** (2 November 2026). The repository states that it contains 27,617 Egyptian medicine/product records and publishes the data under CC BY 4.0.

Source: https://github.com/mahmoudfalous/eg-drugs  
Dataset license: https://github.com/mahmoudfalous/eg-drugs/blob/main/LICENSE-DATA

### Observed dataset coverage

| Metric | Observed result |
|---|---:|
| Records | 27,617 |
| Unique English product names | 27,601 |
| Records with no barcode | 16,717 (60.5%) |
| Records with no active ingredient | 2,928 (10.6%) |
| Records with no manufacturer | 525 (1.9%) |
| Records with no Arabic name | 5 |
| Records with no source price | 1 |
| Distinct non-empty barcode values | 10,482 |

These are data-quality counts, not measures of Egyptian market share, sales volume or popularity.

### Largest source categories by record count

| Source category | Records |
|---|---:|
| Hair care | 976 |
| Skin care | 891 |
| Multivitamin | 864 |
| Multivitamins | 501 |
| Antineoplastic | 436 |
| Dietary supplement | 354 |
| Psychiatric — antipsychotics | 305 |
| Antibiotic — quinolones | 295 |
| Peptic ulcer — proton-pump inhibitors | 281 |
| Antibiotic — third-generation cephalosporins | 280 |
| Iron supplement | 277 |
| Massage products | 261 |
| Psychiatric — antidepressants | 260 |
| Sun block | 229 |
| Antihyperlipidemic — statins | 226 |
| Whitening topical | 213 |
| Calcium supplement | 210 |
| NSAID — acetic-acid derivatives | 201 |
| Sterile solutions | 194 |
| Vitamin D | 192 |
| Antiepileptic — GABA analogues | 188 |
| NSAID — propionic-acid derivatives | 185 |
| Men's tonic products | 185 |
| Oral care | 177 |
| Moisturizing topicals | 172 |
| Antihistamine / antiallergy | 168 |
| Glucocorticoids | 167 |
| Weight-management products | 163 |
| Anti-acne | 161 |
| Macrolide antibiotics | 161 |

The source uses many fine-grained and inconsistent category labels. Category counts are a source taxonomy audit, not an authoritative market segmentation. Some broad groups overlap when normalized.

## 3. Representative names found in the source

Examples below are source records, not a recommendation, current availability statement or endorsement:

- Pain/fever: Abimol (paracetamol presentations).
- Allergy: Alerid (cetirizine presentations).
- Cardiovascular: Concor (bisoprolol products appear in the source README/API example).
- Multivitamins: Centrum.
- Vitamins and minerals: vitamin D, iron, calcium and omega-3 products.
- Skin/hair: moisturizers, sunscreen, cleansers, shampoos, serums and hair-care products.
- Baby care/nutrition: infant formulas and baby-care products.

A product's appearance in a third-party dataset does not establish that a specific pack remains registered, marketed, available, correctly priced or suitable for OTC dispensing.

## 4. Data limitations and safety controls

1. The third-party catalogue is **not the EDA database** and does not provide EDA registration numbers or product-specific EDA approval status.
2. Its published revision is dated 2 November 2026. Prices are volatile; source prices are retained only for provenance and are never copied into branch selling prices.
3. Barcode coverage is incomplete; invalid or absent barcodes are not invented or silently treated as verified GTINs.
4. The source includes a uses-text field. It is deliberately not imported into clinical decision support because the statements are not independently validated and may be overbroad.
5. Product names, ingredient strings and manufacturer names can contain spelling, transliteration and normalization errors.
6. Prescription/OTC/controlled status cannot be inferred safely from therapeutic category or brand name.
7. A product's pack size, strength, form, storage conditions, registration and current price require product-level verification.

## 5. Data model implemented in Pharma

The new reference catalogue is separated from sellable inventory:

- **egyptian_catalog:** third-party reference records, searchable by Arabic/English name, ingredient, company, category and barcode.
- **catalog_import_runs:** import provenance and repeatable import history.
- **products:** additive pharmaceutical metadata fields for generic name, manufacturer, category, product type, registration number, regulatory status, prescription class and source catalogue ID.

The importer is idempotent and pins the source revision. It does not create batches, stock, branch prices or active POS items.

### Import workflow

1. Apply SQL migrations using the existing migration runner.
2. Run **npm run catalog:import** with DATABASE_URL configured.
3. Search the catalogue from the new bilingual Catalogue workspace.
4. An authorized owner/manager may add a reference record to the product register. Imported records are disabled, have no branch price or stock, and are marked unverified.
5. A pharmacist/authorized owner must verify the exact pack and EDA registration, then enter current supplier/branch price, barcode, batch and expiry. Only then should the item be activated for sale.

## 6. Release acceptance criteria

- [ ] EDA registration and OTC status are verified from official, current product-level records.
- [ ] Current selling prices are entered from approved supplier/price sources, not from the reference dataset.
- [ ] Barcode and pack are checked against the physical pack or authoritative GTIN record.
- [ ] Batch number, expiry, cost and received quantity are entered through the existing purchase/receiving workflow.
- [ ] Product remains disabled until review is complete.
- [ ] No medical dosing or treatment recommendations are generated from catalogue category or source uses text.

## 7. Attribution

The reference dataset is **Egyptian Drug Database (eg-drugs)** by Mahmoud Mohamed: https://github.com/mahmoudfalous/eg-drugs. Data is licensed under Creative Commons Attribution 4.0 International (CC BY 4.0). This attribution must be retained in derived distributions.

---

## Related engineering guides

For the broader explanation of Egypt's pharmaceutical ecosystem and how to translate it into a scalable pharmacy platform, see the companion reports:

- [الدليل الهندسي العملي لمنظومة الأدوية في مصر — النسخة العربية](./EGYPT_PHARMACEUTICAL_SYSTEM_REPORT_AR.md)
- [A Practical Engineering Guide to Egypt's Pharmaceutical System — English](./EGYPT_PHARMACEUTICAL_SYSTEM_REPORT_EN.md)
