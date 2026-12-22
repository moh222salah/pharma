# Content needs

Facts that must come from the owner. Nothing here is invented in the product.

1. **Pharmacy VAT treatment in Egypt.** The app has a tax rate per product and no assumed rule. Needed: is the pharmacy's supply VAT-exempt, zero-rated, or at a specific rate, and does it differ per product category (medicine vs cosmetics vs devices)? Until answered, every product ships at 0%.
2. **Legal entity details for the receipt**: pharmacy trade name, branch addresses, phone numbers, and the tax registration / commercial register numbers that Egyptian receipts are expected to carry.
3. **Real branch list**: names and codes for the actual branches (the seed has two demo branches).
4. **Real product catalogue**: names, barcodes, units, pack sizes, and the price per branch.
5. **Near-expiry threshold.** Currently 90 days; confirm the pharmacy's own policy.
6. **Return policy window** (how many days a customer may return an item) — not enforced in code yet, needs the real rule.
7. **Receipt footer text** the pharmacy wants printed (warranty line, phone for complaints).
8. **Whether prices include tax** in the shelf price the cashier sees, or are added at the till. The till currently adds the product's tax rate on top of the price.

## Demo catalogue
`scripts/seed-demo.mjs` fills the shelf with 28 common Egyptian pharmacy items so the
screens can be judged on realistic data. Names, prices and barcodes are demo values for
a demonstration branch, not a price list and not clinical guidance. The names are real
medicines and packs a pharmacy stocks; the prices, barcodes, batch numbers and quantities
are invented for the demo. One list, `scripts/catalog-demo.mjs`, holds the names, forms,
packs, categories and suppliers, so the seed and `scripts/tidy-shelf.mjs` (which corrects a
shelf that is already in the database) can never disagree. The owner's real
catalogue replaces them by import; nothing here should be quoted to a customer.
