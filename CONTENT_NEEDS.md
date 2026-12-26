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

## Seasonal winter / January catalogue (18 items, added 26/12)

These were read from public Egyptian pharmacy listings on 26/12/2026 and stored with the page each
one came from and the market price that page showed. They are marked `seasonal_demo` in the database
so they can be told apart from his own products, and they carry no selling price and no stock.

Sources, per category:
- cold, flu, cough, throat, nasal: https://chefaa.com/eg-ar/categories/medications/cough-cold-allergy
- vitamins and immunity: https://chefaa.com/eg-ar/categories/vitamins-supplements/vitamins-minerals
- devices (thermometer, oximeter, blood pressure): https://chefaa.com/eg-ar/categories/health-care-devices/health-monitors

What he must supply, and nothing here is a substitute for it:
1. His selling price for each item. The market price is stored separately (`market_price`) and is NOT
   used as his price; until he sets one, the card says «يحتاج سعرك» and cannot be sold.
2. His stock. Every item has zero stock, so the till shows it as unavailable.
3. Which of these he actually carries. Anything he does not carry should be deactivated rather than
   left in the grid.
4. His own pack sizes if they differ from the listing; the pack size here is the one the listing showed.

## Batch depth (his data, a dependency not a defect)

Every product carries one opening batch: 611 products, 3,666 batches, one per product per branch, all
named OPENING. A batch picker, FEFO and the near-expiry list only become meaningful once real purchase
receipts start creating more than one batch per product, because until then there is no second option
to pick and nothing to be earlier than. Nothing to fix in the app; it needs his purchasing to start
landing.

## Customers (his data, a dependency not a defect)

The customer list is empty because the shop has not started using it: production holds zero customer
rows, and a credit sale needs one. Nothing to fix in the screen — it renders its own empty state and
the panel adds a customer in two fields — but the receivables report stays at zero until the first
customer is added at the till or in the panel.

## Branch phone numbers (his data, a dependency not a defect)

The receipt's phone line prints only a number that could be dialled — eight digits or more. Every
branch in his table holds a placeholder or nothing:

| Branch | Stored phone | Prints |
| --- | --- | --- |
| فرع الجيزة (BR3) | `0100` | no |
| فرع الشيخ زايد (B4) | `015555` | no |
| فرع الهرم (B5) | `0177777` | no |
| فرع العبور (B6) | `0133333` | no |
| فرع مدينتي (B7) | `0133333` | no |
| فرع التجمع الخامس (B8) | `0166666` | no |
| فرع المهندسين (BR1) | — | no |
| فرع مدينة نصر (BR2) | — | no |

So with «تليفون الفرع على الإيصال» turned on, no receipt prints a phone line yet. The addresses are on
record for all eight branches but in mixed Arabic and English (`Gesr elnile st. ElQattah, Monshat
alqanater` next to `26 شارع احمد عرابي، الحي الاول، مدينة العبور`); if the receipt should read one way,
the address lines are his to reword on the same screen.

## Branch addresses and phones as they will print (his data, a dependency not a defect)

Every branch carries an address and a phone that are transliterations or placeholders rather than the
words a customer should read on a receipt. Nothing is invented here; this is what the database holds,
and the settings screen at `/ar/settings` is where he types the real thing.

| Branch | Stored address | Stored phone | What a receipt would print today |
| --- | --- | --- | --- |
| فرع الجيزة (BR3) | Gesr elnile st. ElQattah, Monshat alqanater | `0100` | a Latin transliteration, and no phone line (four digits) |
| فرع الشيخ زايد (B4) | V5, street of haybr one, elsheikh Zaid | `015555` | a Latin transliteration with «haybr» for «hyper», and no phone line |
| فرع الهرم (B5) | 15 street of haram | `0177777` | English words for an Arabic street, and no phone line |
| فرع العبور (B6) | 26 شارع احمد عرابي، الحي الاول، مدينة العبور | `0133333` | the only address in Arabic, and no phone line |
| فرع مدينتي (B7) | 19 ثاوث بارك، مدينتي، القاهرة | `0133333` | reads correctly; the phone is a placeholder |
| فرع التجمع الخامس (B8) | 3 شارع التسعين،  التجمع الخامس، القاهرة | `0166666` | reads correctly (double space before the district); placeholder phone |
| فرع المهندسين (BR1) | شارع جامعة الدول العربية، المهندسين | — | address reads correctly; no phone on record |
| فرع مدينة نصر (BR2) | عباس العقاد، مدينة نصر | — | address reads correctly; no phone on record |

So with both receipt switches on, three branches print a Latin transliteration where an Arabic address
belongs, and no branch prints a phone line at all. He needs, per branch: the address in the words he
wants a customer to read, and a full diallable phone number.

## كال اوليبه — PH-000621 (seeded from the owner's photos of the pack)
Printed and taken from the pack: Arabic name كال اوليبه, Latin name Cal Oley, form معلق, 100 مل, نكهة البرتقال الصناعية,
manufactured by Marvel Pharma Group for Oley Pharma, NFSA registration 4488/2022, barcode 6224000738884,
composition as printed (كالسيوم 100 مجم، فيتامين د3 160 وحدة دولية، ماغنسيوم 75 مجم، زنك 1.5 مجم، نحاس 0.125 مجم).
Still needed from the owner, and deliberately left empty on the row:
- السعر — the pack prints no price at all (the price line is blank).
- التصنيف — the pack states no category.
- عدد الوحدات في العلبة — the pack gives 100 ml and a dose in spoons, not a count of units.
- The per-dose basis of the composition (per 5 ml, per 10 ml, per spoon) is not printed on the pack; the numbers
  are stored without a basis rather than guessed.
- The message that ordered this row quoted calcium 150 mg and vitamin D3 140 IU; the pack prints 100 mg and 160 IU.
  The pack is what was stored.

## كال اوليبه — the pack contradicts itself on two figures (PH-000621)
Both panels are printed on the same carton and both are stored, each labelled with its panel:
- Arabic panel: كالسيوم 100 مجم، فيتامين د3 160 وحدة دولية، ماغنسيوم 75 مجم، زنك 1.5 مجم، نحاس 0.125 مجم.
- English Supplement Facts panel, per 5 ml: calcium 150 mg, vitamin D3 140 IU, magnesium 75 mg, zinc 1.5 mg, copper 0.125 mg.
Calcium (100 vs 150 mg) and vitamin D3 (160 vs 140 IU) disagree. No side was chosen. The manufacturer needs to say
which panel is right before either figure is used on a label, a report or a shelf card.

## The shop's own name and WhatsApp number (needed for the header and the bottom bar)
- The pharmacy's name is not stored anywhere yet: settings holds no shop record with a name, and the receipt
  header lines are empty. The header shows the branch's real name in that slot until he gives the name.
  Stored where it will be read: settings key `shop`, `{ "name_ar": ..., "name_en": ... }`.
- The pharmacy's WhatsApp number is not stored either. The tile sits in the bar on every screen and says the
  number has to be added; it opens no chat and no number was invented. Stored as `shop.whatsapp`, local or
  international digits.
