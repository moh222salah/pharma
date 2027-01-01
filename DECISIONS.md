# Decisions

Defaults taken while building, each reversible with one word from the owner.

1. **One database, separate database per app.** The app got its own `pharma` database on the hosted Postgres instance already used by the account, rather than a new provider account. Reason: no new billing surface, data still isolated per app.
2. **Owner has no fixed branch.** The owner sees all branches; the till falls back to the first active branch when the owner opens it, and can be pointed at any branch through `?branch_id`.
3. **Stock conflicts never block a sale.** If the server's stock is lower than what an offline device sold, the sale is stored and the difference is logged in `sync_conflicts`. Reason: the medicine left the shelf; the record must match reality.
4. **Client-side prices are stored as charged.** If the device price differs from the server price, the charged amount is kept and the difference is logged. Reason: the customer paid that amount.
5. **Tax is per product, default 0%.** No VAT rule is assumed for pharmacies (see `CONTENT_NEEDS.md`). `settings.vat_default` exists but is not applied to existing products.
6. **Returns are owner/manager only.** A cashier can sell but not refund. Reason: refunds are the usual fraud path; the owner can relax this.
7. **Return restocks the original batch** rather than creating a new one, so expiry tracking stays honest.
8. **Shift expected cash = opening cash + cash payments** in that shift. Refunds are reported separately; they are not netted out of the drawer expectation because they are recorded per branch, not per shift.
9. **Receipt printing goes through the browser print dialog** with an 80mm stylesheet. No direct ESC/POS driver yet.
10. **Session lifetime 12 hours**, one shift. No refresh tokens.
11. **`/[locale]` routes, Arabic default.** `/` redirects to `/ar` through middleware; both locales are pre-rendered per route.
12. **Demo data is labelled.** Seed data uses clearly demo product names, a demo supplier and a receipt header that says "بيانات عرض".
13. **Deploys are manual** (`vercel deploy --prod`), not git auto-deploy, so a push does not ship to production.
14. **Every screen is guarded on the server**, not only hidden in the navigation: a role without the permission is redirected to the daily screen (`src/lib/guard.ts`). Verified with a cashier account against the live deployment.
15. **An automated check account exists**: `cashier.test@pharma.local` (role cashier, branch 1) is used by `tests/offline.spec.ts`. Its password is not in the repository. Deactivate it when it is no longer useful.
16. **Hosting**: the app runs on the account's existing Vercel project space and a dedicated `pharma` database on the hosted Postgres instance already used there. Deploys are manual (`vercel deploy --prod`), so a push does not ship to production.
17. **Transfers need a connection.** Sending and receiving both read two branches' stock, so they are back-office operations; the till keeps selling offline while they wait.
18. **Purchase receiving requires batch and expiry per line**, and refuses to close the order until every line is received.
19. **Printing is a queue, not a synchronous call.** The receipt is drawn in the browser (Arabic shaping is correct there) and sent as an ESC/POS bitmap; a failed or missing printer never blocks the sale, and the queue survives a printer being switched off.
20. **A reprint is a new job with a reason**, linked to the original receipt, and is written to the audit log; it never creates a second sale.

## Phase 1
- The device queue is ordered by a per-device sequence number. The server keeps it unique per device, so two different invoices can never share a slot, and an op whose id is already stored is answered as a duplicate instead of running again.
- An op the server refuses is stored as an exception and dropped from the device queue, so one bad invoice cannot block the till forever. Refused ops are listed in the sync log for the owner to review.
- Stock on hand is summed in the database per product, and the batch list is capped for the screen only. A capped list never feeds a total.

## Phase 2
- A barcode is read from the physical key, not the character, so an Arabic keyboard layout cannot break scanning. A slow key in a text field stays typing; only a fast burst counts as a scan.
- An on-account sale carries the customer's phone as the identity when the device has never seen the server list, so a first sale to a new customer works offline.
- The batch stays chosen automatically (nearest expiry) unless the cashier names one on the cart line.
- A refused sale is reported to the cashier on the spot; the till never silently drops an invoice.

## Phase 3
- One formatter prints every date and time, in the shop's timezone, with Western digits. The server and the browser must produce the same string or the page re-renders and a time changes under the user.
- A customer's balance is the sum of the ledger, never a stored number, so it cannot drift from the invoices that made it.
- A label carries a 2D code (the plan's ZXing choice) holding item code, batch and expiry, plus the human-readable digits, so it can be scanned or typed.
- A list on a screen is a page, and the number that matters (stock on hand, invoice count, a customer's balance) is always summed in the database.
- A refused action is reported to the person who took it, never dropped silently.

## Phase 4

- **A conflict is closed by a person, not by a rerun.** The record keeps who closed it and
  the note they left, because the next person to look at the item needs to know what was
  decided, not only that something was.
- **A stale terminal charges the price it quoted the customer.** The sale is not rejected
  over a price difference the customer never saw; the difference is raised as a task. The
  alternative — refusing the sale — leaves a customer at the counter holding cash for a
  price the shop already changed.
- **Availability counts only sellable units.** Expired stock is reported next to it with its
  own number instead of being folded in, so nobody promises a customer an expired box.

## Phase 5

- **The queue is written inside the sale's transaction, and sending is separate.** The plan's
  bar is that turning an adapter off stops neither a sale nor a print, which only holds if the
  sale never waits on the authority. A failure while queueing is contained and recorded on the
  sale rather than thrown, so a defect in this module can never take a sale down with it.
- **No invented receipt numbers.** Without credentials the live adapter fails with a reason and
  the document stays queued. The sandbox references are prefixed SBX- and the screen says so.
- **A failed document keeps its place in the queue.** The authority must receive invoices in
  the order they were issued, so a failure is retried in place, never skipped ahead.

## Phase 6

- **Tests run against a test branch, not the shop.** A branch flagged `is_test` holds test traffic.
  Its sales are kept, never deleted, and left out of the dashboard's day totals and recent list, so
  the first screen a pharmacist opens is the shop's own day.
- **The demo day is seeded, not typed.** `scripts/seed-day.mjs` writes a realistic day for the demo
  branch (one to four items per basket, cash and card, stock movements behind every line) so the
  dashboard reads like a pharmacy rather than like a test run.
- **Existing test sales were moved, not removed.** 606 invoices created by earlier test runs moved
  to the test branch with their stock movements, and the demo branch's shelves restored with an
  explicit adjustment per batch, because a movement trail has to explain itself.

## Another agent commits to this repo in parallel

**Decision.** This repository is shared with a second agent working for the same owner.
Its work is treated as the newer truth, never as something to undo.

Every push follows the same four steps, in this order:

1. Fetch `main` from origin and list what landed there that we did not author.
2. If anything did, rebase our lane commits on top of it. Never force-push, never revert,
   never rewrite their commits, and never leave the branch in a state that drops their work.
3. On a conflicting file, take their version and rebuild our change on top of it. If the
   change cannot be rebuilt cleanly, drop ours and continue from theirs.
4. Same for schema and data: our migrations and seeds adapt to what they created instead of
   undoing it.

**Why.** The owner runs work on this repository in parallel and reads the result, not the
process. A push that reverts another agent's commit costs him work he cannot see us lose, and
a merge conflict he has to arbitrate costs him attention he does not want to spend. Their
version winning is the cheaper error: our change can be rebuilt, their commit cannot be
recovered from a force-push.

**Consequence.** A conflict is not a blocker and is not reported as one. It is resolved in
their favour, the outcome is written here, and the lane keeps moving.

## Demo data is tidied, never deleted (standing default)

The shelf, the suppliers, the customers and the returns the build's own checks leave
behind are retired, not removed: a product or a supplier is set inactive, a return is
marked voided with a stated reason, a batch the checks opened on a real branch is
emptied. Every row keeps its invoice, its stock movement and its audit entry, and every
total stops counting it. `scripts/tidy-shelf.mjs` and `scripts/tidy-returns.mjs` apply
this (the second also retires shifts and purchase orders the checks left behind); both are
safe to run again. A test branch (`is_test`) is hidden from shop-wide
views and totals. This stands unless the owner says otherwise.

## Pass 1 conflict with Claude's TableCards commit (58191c1)

Claude landed «tables become labelled cards on a phone» while pass 1 was in flight.
The conflict was one block in `src/components/Shell.tsx`: his `<TableCards />` mount
against the `CommandSearch` line this pass removed. Resolution per the standing order:
his `<TableCards />` is kept and runs, and the old command palette stays removed because
the header's instant search replaces it. Nothing of his was reverted.

## The six-up card after Claude's till-card commit (7c7136e)

Claude's commit gave every product card a second name line in the other language and a big add
button beside the price. At six across the card is 116px, and both were cut: the second line read
«Amoxicillin 500m...» and the price read «…68.00 ج.م.». A money figure with its first characters
missing is a defect the owner would find before any other, and a clipped name is the exact thing he
rejected on this screen. Resolution, built on top of his commit rather than over it: the second name
line is removed (the locale switch already shows the other language), the add button moves up to the
count row, and the price gets its own line with no truncation. His taller card, his add button, his
green/amber count states and his artwork all stay. Measured after: 0 clipped names and 0 clipped
prices across all 29 cards at 1440, 1024, 768 and 390.

## The home page after the rebuild (Dec 24)

The four cards under the hero used to repeat the hero: today's sales, invoice count, cash, cards.
Today's sales and the invoice count are already in the hero, larger, so the four now answer
something the hero does not — cash, cards, the other methods, and the average invoice — each with
the share of the day it represents. Nothing is lost: the day's total and count stay in the hero,
where they belong.

A "what needs you" block sits above the charts. Its four numbers are counted from rows (below the
minimum, out of stock, batches inside the expiry window, shifts still open), never from a constant,
and each one is a door to the screen where it is fixed. The owner's branch scope decides the count:
an owner without a chosen branch sees the whole shop, a cashier sees their own.

## The home screen opens in place, not in a page load

The counters above the charts are buttons, not links: tapping one opens the rows behind it
underneath, on the same screen, with the tile marked open. Every row inside still leads to the
screen where the thing is fixed, and the panel carries its own way there, so the count is both a
door and a drawer. A pharmacist reading the day should not lose the page to read one row.

The latest-receipts list filters where it stands: a box that takes a serial number or an amount in
Latin or Arabic digits, four method chips read from the payment rows each receipt was settled with
(a sale split across methods is named "other" rather than being pushed into a clean case), a count
that names itself correctly in both languages, and one tap that clears both the word and the chip.
The list shows twelve rows and opens the rest without a page load; the expiry and low-stock lists
show four and open the rest the same way.

Motion is the panel's 200ms arrival only, and it is switched off under reduced motion. Everything
is a native button, input or link, so the keyboard reaches it without a handler.

## The catalogue import writes nothing until it is clean

Upload is always a dry run: every sheet is validated against the same schema the write path uses,
and the screen shows a per-row report with the sheet, the row number, the column and the problem,
in the file's own row numbering so a person can go straight to the cell. The commit button exists
only when the report is empty, and the commit re-runs every check before it writes — a stale tab
cannot slip a row past it.

A duplicate sku, an existing batch, an unknown branch code and an unreadable date are errors, not
defaults. Nothing is upserted silently: a catalogue import that quietly overwrites a price or
attaches stock to the wrong branch is worse than one that refuses and says why. The whole write is
one transaction: all of it or none of it.

The importer reads exactly the workbook the owner was given, by sheet name and column name, and
nothing else. A workbook with different headers is refused sheet by sheet rather than guessed at.

## A voided shift is kept, named and left out of the figures

A shift that was closed by mistake, or by a test, is marked void with a reason rather than deleted:
the row stays in the record and the shifts screen lists it under «ورديات ملغاة» with the reason, so
the history says what happened instead of a drawer quietly disappearing.

A voided shift is not money. The «الفرق» tile sums the variances of the shifts that still stand, so
a struck-out variance cannot leave a false loss on the owner's screen with a note next to it. The
same rule the returns and purchases screens follow: keep the row, name the reason, keep it out of
the totals.

QA scripts may only drive a shift on a branch marked is_test. A script that can close a real drawer
writes a false financial row into the shop's history, and no test is worth that.

## The identity: his palette, the 4px rule, glass, and gradient depth

The system's colour is his, sampled from his own screenshots and then revised on his order: pale
canvas, white cards, navy chrome, one blue action. There is no warm colour anywhere — the warning
tone is violet, offline is teal, danger is rose — because he asked for the orange gone and a cool
system kept cool rather than warmed up elsewhere.

The signature is a 4px rule across the top of every card, gradient from its accent to 34% of
itself, plus a bloom of the same colour at the inline-end top corner painted as the card's own
background so it is clipped and can never push the page sideways. The rule's colour is bound to
meaning — blue for the system, teal for stock, violet for money — never to a card's position in the
DOM, because a rule that changes colour when a filter removes a sibling is decoration pretending
to be information.

Depth is layered: a colour field behind the page, a glass surface over it, a hairline, a shadow.
The header is 68% surface with a real backdrop blur, over two fixed radial fields, so it has
something to blur. Money cards lead with the figure and carry their share of the day as a hairline
bar; shortcut cards lead with an icon. Two rows of the same shape would read as one strip.

## The cashier is a register, not a page

Two panes from 1024px up: the shelf and a persistent order pane, both full height. Below that the
order pane becomes a sheet that rises from the bottom bar, and the shelf stays dense — two across at
360, three at 393, four at 768, six at 1440. No view is allowed a dead region larger than a card.

Each cart line is a card with a 4px rule coloured by the product's dosage form — the same colour its
shelf tile carries — the name, the unit price under it small, a quantity stepper, and the line total
at the far end, with remove on the row. The total is the largest element in the pane and the pay
button is the one filled action.

An owner with no chosen branch opens the till on the branch that actually holds stock, not on
whichever branch sorts first: a register that opens on an empty shelf reads as a broken shop. The
demo branch's catalogue carries demo prices and opening batches tagged DEMO-SEED, and the hero
notice on every screen still says the figures are demo.

## Catalogue categories: 67 imported groups mapped to the shop's 13

The supplier price log carries 67 group names (عام، ادوية مضاد حيوي، ادوية الضغط، مضادات الالتهاب،
ادوية السكر، ادوية قرحة المعدة، مسكّنات، ادوية الحساسية، …). The cashier cannot work a 67-chip rail,
so the shelf shows the thirteen top-level categories the shop named, and the imported group stays
available as a secondary filter inside the one it belongs to.

- The map lives in `src/lib/categories.ts` as ordered rules, first match wins, on the group name:
  antibiotics, pressure/heart, anti-inflammatory and pain, diabetes, stomach/ulcer, chest/allergy,
  vitamins and supplements, cosmetics, supplies, mother and child, nutrition.
- Anything the rules do not recognise lands in «أخرى» rather than disappearing. «عام» stays its own
  top-level tab because the import uses it for 114 items whose group was never recorded.
- Alternatives considered: keeping all 67 chips (rejected: unusable at a counter), deleting the
  unmapped groups (rejected: items would vanish from the shelf), a hand-typed mapping table per item
  (rejected: it would need the owner for 396 rows before the shelf worked).
- The mapping is a display rule only: no product row changes, so a better map later is one file.

## The receipt number: MOH-000123, sequential and gapless per branch

A receipt is the document a customer brings back and a pharmacist matches in the system, so the
number on it has to be short, human, and unique inside the branch that issued it.

- Format `MOH-` plus six digits, allocated per branch from `branch_counters.receipt_seq` inside the
  same transaction that writes the sale, with the counter row locked by the `update ... returning`.
  Two tills committing at once therefore get two different numbers and neither skips a value.
- The UUID `sales.id` and `sales.client_id` stay as internal identities; neither is printed.
- Existing sales were backfilled in creation order per branch, and a unique index on
  `(branch_id, receipt_no)` makes a duplicate impossible.
- The barcode payload is the receipt number itself, so scanning the paper returns the sale.
- Alternative considered: one global sequence (rejected: a branch's receipts would jump by however
  much the other branches sold, which reads as missing invoices), and a date-prefixed number
  (rejected: longer, and it changes meaning at midnight).

## FEFO across several batches, and what happens when the shelf runs out

A sale line is no longer tied to one batch. The allocator walks the branch's batches earliest
expiry first, ties broken by receipt time then id, skips expired batches and batches at zero, and
writes every allocation as its own row in `sale_line_batches` with the quantity and the batch's
cost. A return reads those rows and puts the units back into the batches they came from, in expiry
order, so stock and expiry stay true after a partial return.

The batch rows are read with `for update`, so two tills cannot take the same last units: in the
concurrency test two sales of two units against two available returned 200 and 409, left zero
stock, and never drove a batch negative.

Online versus offline is the decision that mattered:
- A sale rung up now, against stock the server can see, is refused with `409 insufficient_stock:<n>`
  when the batches cannot cover the line. The cashier learns at the counter.
- A sale that was rung up offline already happened on a real shelf. It is recorded with the exact
  shortfall in `sync_conflicts` and flagged for review, never silently rewritten and never thrown
  away, because the customer walked out with the goods.

Alternatives considered: one batch per line with a manual picker (rejected: it hides what the shelf
actually did and makes returns land in the wrong batch); rejecting offline short sales (rejected: it
deletes a real sale); silently trimming the quantity (rejected: it rewrites what the customer paid).

## Catalogue growth and the uniform opening shelf, 2026-12-25

He ordered: every item present in every current branch, more than 500 items, at least 100 units
each, and the coloured background removed from the item card.

**Where the extra items came from.** The catalogue grew from 396 to 616 by reading the Egyptian drug
directory at adwya.org/medicines, the same family of source the first 396 came from. Each entry
carries its Arabic name, its Latin name, its pharmaceutical form, its therapeutic group and its
indicative price in EGP; the file records the page each price was read from in
`data/catalogue-sources-2026-12-25.md`. A card shows two prices when the site also offers a cheaper
equivalent: the first is the preparation's own package price and that is the one used, the second is
the alternative and is ignored. An item whose price could not be read stayed out rather than
carrying a guessed figure, which is why the catalogue stops at 616 rather than being padded.

**One price per branch.** Every real branch now carries its own price row for every product, at the
catalogue price. A branch price that differs from the catalogue is his to set later; inventing a
branch-by-branch difference today would be a figure with no source.

**The shelf opened at 100 units per item in every real branch.** His words are the authority for a
uniform quantity, so this overrode the earlier rule that kept demo stock off his branches. Each
branch holds one opening batch per product, batch number `OPENING`, 100 units, recorded as a
`receive` movement with reference `opening_stock`, so the ledger explains where the units came from
and the app's own one-click opening-stock action still sees an honest history.

**Cost is 0, and the screen says unpriced rather than zero.** He gave quantity, not cost. Stock
valued at 0.00 ج.م reads as a worthless shop, so the stock screen shows «غير مسعّرة» beside the
counted units whenever the value is zero and the units are not, and names what it is waiting for:
his stock file with a cost per item. A zero cost is a known unknown, not a price.

**No expiry dates.** He gave none. The opening batches carry no expiry, the till says
«بدون تاريخ انتهاء» in the batch picker, and the expiry report leaves them out instead of treating
them as expired. FEFO therefore has nothing to order yet, and the near-expiry badge stays off.

**Receipt counters untouched.** No sale was rung up while doing this; his first invoice is still
MOH-000001.

**The hero owns the figures; the card row under it is gone (الورديات, المبيعات).** The hero band
now carries open/closed/variance on الورديات and sales today/receipts/refunds on المبيعات, so the
row of stat cards directly under each hero repeated the same numbers a second time on the same
screen. It was removed on those two pages only. المخزون keeps its branch card and its opening-stock
card: those are per-branch detail, not a copy of the totals, and the branch card is the only place
the per-branch quantity lives. Nothing else on either page changed.
Reversal word: put the row back by re-adding the `grid grid-cols-2 … xl:grid-cols-4` block of
`<Stat>` items under the `<PageHeader>` on either page; the figures it read (`openCount`,
`closedCount`, `varianceTotal`, `history.length`, `salesTotal`, `refundsTotal`, `netTotal`) are
still computed in the page and only `netTotal` was dropped, so restore that line first.

**One account: moh222salah@gmail.com absorbed admin@pharma.local (2026-12-25).** He ordered the two
owner accounts merged into one named `Admin` on his own email. The surviving row is
`eecc3ecd-e815-4077-92f0-33f76c79d0c1` (`moh222salah@gmail.com`): its name is now `Admin`, its role
`owner`, which holds all eighteen permissions the matrix defines, and its password hash and sign-in
email were not touched, so the credentials he signs in with today are the same ones. The absorbed
row `1eb06656-3b34-48cb-98dd-3afa2e2a70f1` (`admin@pharma.local`, a demo account) had everything it
owned moved to the survivor first — 23 sales, 1 shift, 186 stock movements, 3 print jobs — its six
sessions ended, and then it was deleted from the table rather than voided, so the user list has no
second owner and the deleted counter did not grow. The move is written to the audit log as one entry
(`users.merge`). The exact ids that changed hands are in `docs/merge-2026-12-25-admin.json`.
Reversal: create the account again through the users form (أحمد فتحي, admin@pharma.local, owner,
demo) with a fresh password, then set the owner column of every id listed in that file back to the
new id; the account row's own password cannot be restored, and the moved rows cannot be identified
afterwards without that file, because the merge overwrote the column it would have to read.

**Branch codes renumbered (2026-12-25).** He ordered the display codes changed: فرع الجيزة (the main
branch) is B1, فرع الشيخ زايد B2, فرع المهندسين B3, and the branches he did not name keep their
relative order — مدينة نصر B4, الهرم B5, العبور B6, مدينتي B7, التجمع الخامس B8. Only `short_code`
moved; the stable `code` (BR1, BR2, BR3, B4 …) and every branch id are unchanged, so no link, session
or stored reference moves. The change is one audit entry (`branches.renumber`).
A receipt is a document, so the code it was issued under now lives on the sale (`sales.branch_code`,
migration 026, backfilled from the codes in force at the time). Sales already issued keep printing
their original code; only new sales carry the new one.
Reversal, by branch id: dd7bab47-779d-4575-9c58-cf0ddd4d1946 B1→B3, 30dd7760-b6ef-4527-96af-f0b0e6fce99f
B2→B4, f3159e3b-efca-4fee-9d57-041eb22e2bb7 B3→B1, f790fbc6-7988-4075-a6c3-be453ddc64e4 B4→B2,
781a6efc-0300-4e47-82bb-b8fdcbd1960e stays B5, 31b4db9d-35bb-465d-a65b-8eb10ca14618 stays B6,
65e70419-4bd7-44a0-a1d1-a307b9424800 stays B7, ff1e5afd-20b6-4648-bd85-9d45b7ca81a0 stays B8.
Set them back in that order with `short_code` cleared first, because the codes are unique; and leave
`sales.branch_code` alone, since it records what each receipt actually printed.

**His till-page design met Claude's on the same screen (2026-12-25, 20:55).** Claude had pushed three
commits to main (b60ab2c, 7ca47e7, 62ff32d) that restyle the till with the command-center styles and
the Alexandria/Manrope type stack. My rebuild of the same band collided with the last one in
`globals.css`, where both append a block. Resolution follows the standing order: Claude's block is
kept exactly as it is and mine is appended after it, touching no selector of theirs, so their code
runs and the new work sits on top. My part is the rail moved inside the navy field and the
pointer-driven light; their part is the command-center styling and the font stack.
Reversal: drop the `.pos-stage` block at the end of `globals.css` and the `pos-stage` wrapper in
`PosTerminal.tsx`; everything above it is Claude's and is untouched by this commit.

## The phone till header is two rows, and nothing in it pins

Order: on a 390 viewport the hero and the filters are exactly two horizontal rows, the hero on top
and the filter strip directly beneath it, reading as one designed block; nothing in that stack may
stay fixed or sticky while the page scrolls; every label, placeholder and value must be readable at
rest in both themes before any pointer or scroll motion begins.

What was built:
- `.pos-hero.pos-stage` is `position: static` below 768px, with no background image, no shadow and no
  overflow clipping of its own. The navy field and the rounded edge moved onto `.pos-hero-head`, so the
  hero is a normal row in the page flow and scrolls away with the cards. The pointer stage and the
  pointer light are not rendered on the phone at all.
- `.pos-rail` is a plain surface row under the hero: the search field takes the full width, and the
  three controls sit under it on one line - favourites, category, order.
- The order control's full name ("Default order" / "الترتيب الافتراضي") does not fit beside the
  category on a 390 line and clipped to a bare chevron, which reads as a dead button. The phone names
  the same choice in one word (`SORT_LABEL_S`: Default / Name / Price up / Price down / Expiry) and the
  full name returns from `sm` up. Same value, same menu, same test ids.
- The rail controls are forced onto `--surface-2` / `--ink` / `--muted` at full opacity, so no label
  rests washed out in either theme.

Pointer motion stays on the desktop, where the stage, the light and the grid drift run. On the phone
motion is never what makes a label readable.

Measured (local production build, live data): hero 196px (ar, 390) / 192px (en, 390) / 235px (ar, 1440)
/ 231px (en, 1440); `scrollWidth` equals the viewport at 360, 390, 768 and 1440; hero `position: static`,
`top: auto`, and its bottom edge sits 1102px above the viewport top after a full page scroll.
Frame cost at 1440 with the pointer moving over the hero: 228 frames, 16.7ms average, 16.7ms p95,
16.8ms worst, none over 32ms.

<!-- deployment trigger: 2026-12-25T19:25:41Z -->

## The till header is his drawing, and the motion is meant to be seen

Order: the navy panel is out. Two rows only, matching the screenshot he sent: a compact title row -
«الكاشير» bold on the page background with the branch and shift line in small grey type - and under it
one line inside a light rounded card holding the search field, the favourites star, the categories
control and the order control, each reading its value. The no-pin rule stays for a phone. The earlier
fixes stay: legible at rest in both themes, no horizontal scroll at any width, the branch name in the
page's language.

What was built:
- The hero is a light card: `--surface`, a hairline border, one radius, a 3px accent rule along its top
  edge. No navy field, no gradient panel, no glow behind the title, no sheen. The pointer stage and its
  navy field are gone; the title row carries no colour of its own.
- Two rows, nothing else. The figures that used to ride in the header (items on shelf, in cart) are
  removed from it, as his screenshot shows only the branch and the shift.
- Row two is one flex line that never wraps: the search takes the leftover width and the three
  controls size to their content. On a phone the long names give way to the short ones - «الكل»,
  «افتراضي», and «ابحث…» in the field - so the line stays one line and no control ever collapses to a
  bare chevron. The full names return from 640px up.
- On a phone the card is `position: static`: both rows scroll away with the page.

Motion, rebuilt because he rejected the old one as barely-there: a light inside the card follows the
pointer - a broad accent wash with a bright core, painted inside the card's own box so it can never
widen the page - and it glides after the cursor instead of snapping (`@property` on the two position
variables). The title drifts against the pointer and the branch line with it, the bright segment of the
top accent rule tracks the pointer's x, the card's edge and shadow warm as the pointer arrives, and the
search, the star, the categories and the order controls lift and take the accent colour as the pointer
crosses them. Everything is transform, opacity or a small paint inside the card. With
`prefers-reduced-motion` the card is completely still and no label depends on any of it.

Measured (local production build, live data): header 107px at 390 and 95px at 1440; `scrollWidth`
equals the viewport at 360, 390, 768 and 1440; on a phone the hero is `position: static` and its bottom
edge is 1165px above the viewport after a full scroll. Pointer sweep at 1440: 237 frames, 16.9ms
average, 16.8ms p95, two frames over 32ms (one 50ms at the moment the light first appears).

## The favourites control leaves the till, the shift reads its hour, and the phone line is measured

Orders: the favourites star goes off the till page entirely - not hidden, not disabled, not moved into
a menu; the favourites data stays, the control does not. The phone hero is one line: «الكاشير» on the
right, the branch and shift on the left, and the shift reads the hour it opened in 12-hour form with
AM/PM - «وردية الآن منذ 7:30 PM» - instead of an elapsed stopwatch. The second line is the search and
the two controls on one line, the search taking about half and «كل الأصناف» and «الترتيب الافتراضي»
sharing the rest, both keeping their full names. And a real defect: the product grid was painting over
the bottom of the header card on his phone.

What was built:
- The star button is removed from `PosTerminal`; `tab` can no longer become `fav` from this screen. The
  favourites flag and its data path are untouched.
- `fmtClock12` in `lib/dates.ts` formats the branch clock as the cashier reads it: Cairo time, 12-hour,
  Latin digits, "7:30 PM". The header uses it with `shift_now_since` («وردية الآن منذ» / "Shift open
  since"). With no shift open the wording is unchanged.
- The phone rail is a three-column grid - the search, then the two controls sized to their words - that
  never wraps. The two names are set at .6rem with tight padding so both stay whole at 360: measured
  «كل الأصناف» 76px, «الترتيب الافتراضي» 105px, neither clipped, and the search keeps 40% of the line at
  360, 45% at 390 and 48% at 412. Half the line for the search and a quarter each for two Arabic names
  that long is not arithmetically possible at a readable size; the full names won, as ordered.
- The overlap: the header had no stacking context on a phone (`position: static`), so composited cards
  from the grid could paint over it. It now owns one - `position: relative`, `z-index: 2`,
  `isolation: isolate` - while staying an ordinary row in the page: nothing pins, and after a full
  scroll its bottom edge is far above the viewport. Verified with `document.elementFromPoint` at 60
  points across the card (top edge, middle, bottom edge) at 360, 390 and 412, at rest and after a
  scroll: every point returns the header or its own content, never a card.

Measured: header 101px at 360/390/412 and 95px at 1440; `scrollWidth` equals the viewport at 360, 390,
412, 768 and 1440; the shift clock formats 19:30 as "7:30 PM", 07:05 as "7:05 AM", 00:00 as "12:00 AM".

## The phone header line is one row, and the shift reads left to right

Order: on a phone the whole line - «الكاشير» together with «فرع الجيزة · وردية الآن منذ 1:08 AM» - sits
in one horizontal row, and the hero is polished inside the same visual language.

What was built:
- `.pos-hero-head` on a phone is `flex-wrap: nowrap` with the title at the inline start and the branch
  and shift line at the inline end, both on the same baseline. The meta type steps down to .66rem so the
  whole sentence fits beside the title at 360 without clipping or ellipsis: measured title 63px, meta
  173px Arabic / 196px English, nothing clipped, at 360, 390 and 412.
- The clock is isolated (`dir="ltr"`, `unicode-bidi: isolate`) so an Arabic line reads "1:08 AM" and
  never "AM 1:08".
- Polish inside the current language: one baseline for the pair, a tighter card (79px tall on a phone),
  and a small shift dot before the branch name - filled when a drawer is open, quiet when none is - in
  the same language as the app's connection dot.

Measured: header 79px at 360/390/412; `scrollWidth` equals the viewport at 360, 390, 412, 768, 1440; the
shift line stays on one row in both languages and both themes.

## The phone hero: air between the rows, a drawn rule on top, one accent per filter icon

Order: widen the space between the two hero rows on the phone only, make the blue mark on top of the
hero a deliberate treatment instead of a stray edge, and put a distinctive colour above each filter icon.

What was built:
- The filter row drops away from the title row by 11px on a phone (measured head-bottom to rail-top;
  it was 0 before). The card grows by the gap and nothing else moves: hero 90px tall, up from 79px.
- The mark on top is now a rule: 3px, inset 15px from each corner, rounded ends, brand blue with the
  lightest touch of glow under it. It reads as drawn on the card, not as a clipped edge. The laptop's
  travelling highlight is untouched.
- One accent, three controls: a 16px brand-blue bar sits 3px above the magnifier and above the chevron
  of each filter control - same width, same height, same clearance - so the row reads as a set.
  Phone only; the laptop header is exactly as he accepted it.
- No new colour and no new surface: the accent is the same `--accent` the app already uses for its
  interactive blue, and the marks are strokes, not fills.

## The invoice number: PH-B1-26122026-001, taken by the database

Order: the reference number must be automatic and professional in the shape
`PH-B1-26122026-001` - pharmacy short code, branch short code, today's date as DDMMYYYY, and a
per-branch daily sequence from 001 - instead of the old `MOH-01-A-20261226-0002`.

What was built:
- `invoice_sequences` holds one row per branch per day. The number is taken with a single atomic
  upsert (`insert ... on conflict do update set last_no = last_no + 1 returning last_no`), so two
  tills in the same second take two different numbers, and nothing reads a value before writing it.
  Day is the Cairo date, so the sequence resets at Cairo midnight, per branch.
- The payment sheet asks for its number when it opens (`POST /api/sales/next-no`), so the number is
  on screen before the money is taken and is the number the sale carries. Closing the sheet without
  a sale gives the number back, so a change of mind leaves no hole in the day.
- The sale writes that number if it is still free; if another till took it, the sale takes the next
  one and answers with the number it actually used, which the till then shows and prints.
- The pharmacy code is one setting, `settings.invoice.pharmacy_code`, default `PH`, used by every
  branch. It is the only place the name part of the number comes from.
- Existing invoices keep their old numbers. Nothing was renumbered.
- Offline, there is no server to ask: the till makes a number in the same shape on the device and
  the commit replaces it with the branch's own.

Proof of atomicity: 25 simultaneous requests to the numbering endpoint against the live database
returned 25 distinct numbers, 001 to 025, no duplicates and no gaps, and every one was handed back
so the day started clean.

## The shelf order is a field, and Arabic sorts like Arabic

Order: two real medicines from the catalogue must lead the till grid, and the ordering must be
something the owner can change himself, not a hard-coded list. Also: the default order was sorting
Arabic by code point, which is not an order a pharmacist reads.

What was built:
- `products.sort_order` (integer, nullable). A product with a number leads the grid, lowest first;
  everything else follows in name order. It is editable on the catalogue card's edit panel
  («ترتيب الشبكة»), so the owner changes the order himself with no code change.
- The default order is `sort_order asc nulls last, name_ar collate "ar-x-icu"`. The ICU Arabic
  collation groups أ إ ا with the alef and orders by the next letter, so the grid now reads
  اب..., ات..., then the rest, instead of code-point order that put «أنجيوفوكس» before «ابيدرا».
- Pinned items lead the shelf even with no stock, so a seasonal catalogue can be shown at the front
  without pretending it is on the shelf; the card still says it has no stock and no price.

## A seasonal catalogue that says where it came from, and never invents a price

Order: add winter/January items that are actually sold in Egypt, ahead of the two cards he pointed
at, with real names and pack sizes from public listings, and never present a market price as his.

What was built:
- 18 items across cold/flu/cough/throat/nasal, vitamins and immunity, and devices (thermometer,
  oximeter, blood pressure), each stored with `source_url` (the Chefaa category page it was read on),
  `market_price` and `market_price_seen_on`, and flagged `seasonal_demo` so it can be told apart
  from his own products.
- No selling price and no stock are set. The card says «يحتاج سعرك» instead of a price and
  «موسمي» instead of a red out-of-stock badge, and tapping it explains instead of adding a
  zero-price line. A market price is not his price, so it never appears as one.
- They lead the grid through `products.sort_order` (negative numbers), the same editable field he
  can change on the catalogue card, so nothing about the order is hard-coded.
- CONTENT_NEEDS lists exactly what he must supply: his prices, his stock, which items he carries,
  and his pack sizes where they differ.

## The till opens alphabetically, and remembers what each till was left on

Order: the cashier screen should sort items alphabetically, automatically and dynamically, and a new
product should slot into its place by itself.

What was built:
- The default order is now alphabetical, not the shelf pins: `sort` starts at `name`, which sorts by
  the Arabic name with the browser's own Arabic collation, so a product added tomorrow lands in its
  letter without anything being re-run.
- «الترتيب الافتراضي» is still in the menu and still means the owner's `sort_order` pins; it is a
  choice, not the default. The winter catalogue and the two pinned medicines lead only when he picks it.
- The pins no longer hoist under an alphabetical list, so an alphabetical grid is alphabetical all
  the way down; the in-stock-first split still applies, with each half in alphabetical order.
- The choice is remembered per device in localStorage (`pharma-sort`), so a till left on «الأقل سعراً»
  opens that way next time and a fresh till opens alphabetical.

## The card accent is a drawn rule with a meaning, not a stripe

Order: the thin line above each home card read as random; it had to become a deliberate design.

What was built:
- The rule is 3px, inset 14px from each side so it begins and ends inside the card, with round ends,
  a soft bloom of its own colour under it, and the same geometry on every card. It is painted at the
  top edge and cannot float over the corner or end raggedly.
- Colour is meaning, not position: three tones bound to the tokens the app already uses - selling and
  money (`--accent` blue), stock (`--teal`), people and administration (`--violet`). Every dashboard
  card declares its tone by what it is about (`tone-sales`, `tone-stock`, `tone-ops`), and the screen
  hues were collapsed from eleven arbitrary hues (two of them orange) to those same three families,
  so an icon and a card for the same subject can never disagree.
- Reduced motion: no animation is added; the rule is static, and the existing reduced-motion rules
  still cover the cards' own transitions.

## Permissions wired to his two answers

He settled the two open questions: a branch manager has his own branch's powers, and the stock
figures and expiry belong to the branch manager and the owner. What that turned into in the code:

- **Own records.** A cashier reads the invoice he rang. `/api/sales/[id]` now checks the permission
  and then the owner of the row (`own_records_only`), and the sales screen and the home screen filter
  their rows and their figures to his own (`ownRecordsOnly`). A manager and above read the branch.
- **Staff scope.** A new `staffScope` answers one question for both the users screen and the users
  API: owner and admin reach every branch, a manager reaches his own branch's staff only, everyone
  else reaches nobody. A manager cannot hand out a role that outranks his own, cannot touch an
  account above him, and cannot grant a permission he does not hold himself.
- **A role is shop-wide.** Defining a role is the owner's and the system admin's, not a branch
  manager's, and the screen no longer draws the "new role" button for him.
- **Stock figures.** `stock.view` guards the shelf API, `availability.view` guards the per-branch
  availability API, the products list returns `null` quantities to a role without `stock.view`, and
  the bell only counts stock and expiry for a role that may see them. The home screen drops the
  stock-health, low-stock and expiry cards for those roles, and the quick row only draws doors the
  person can actually open.
- **The till.** It still receives the shelf it sells from - a sale cannot be rung without it - but a
  role without `stock.view` is never shown a quantity or a day count in the batch picker; it names
  the batch and says it is sellable. This is the one place where the rule is applied to what is
  printed rather than to what is fetched, and it is recorded in the matrix.
- **Migration 030** applies the two rulings to the roles that exist today: the cashier loses
  `stock.view` and `availability.view`, the manager gains `users.view` and `users.manage` and loses
  the shop-wide integrations screen.

## Signing in as a user

He asked for a door on each user card that enters the system as that person. Impersonation is a
loaded gun, so the rules are in the server, not in the button:

- **Who.** The owner and the system admin, and only them. An admin can never enter the owner's
  account; nobody enters a locked role. The target has to be an account the caller could already
  see and change (the same staff scope the staff screen uses), and it has to be active - a disabled
  account is refused with its own reason rather than a silent failure.
- **How.** No password is asked for and none is revealed: a session row is created for the target
  user with `impersonated_by` set to the caller, so the session carries that person's identity,
  branch and permissions and nothing more. Every screen, every refusal in the matrix applies
  unchanged, because it is simply that user's session.
- **The way back.** The caller's own session token is kept in its own httpOnly cookie, and the
  return action deletes the impersonated session and puts the original back. Returning restores the
  session; it does not sign him out.
- **The bar.** While the session belongs to someone else, a bar sits above the shell on every
  screen: who he is acting as, the address, who he really is, and one action back. It cannot be
  dismissed.
- **The record.** Both ends are audited against the person who did it - `user.impersonate.start`
  and `user.impersonate.end` - with both names in the summary, and they show in سجل الحركات.
- **No nesting.** While already impersonating, entering another account is refused; he returns first.

## Slice 1 of the interface rebuild: the band

The home screen's hero became a dashboard band rather than a title bar with numbers beside it:

- **Who and when.** The branch and the day sit in an eyebrow pill above the title, and the band says
  when it was last read with a clock and a round refresh control that re-reads the screen from the
  server. A figure without its time is a figure you cannot trust.
- **One loud figure.** The day's takings are set at display size and start where the page starts, with
  the digits isolated so they read left to right inside an Arabic line. The comparison line under it
  carries the same-hours-against-yesterday reading and the invoice count, so the number is never read
  alone.
- **Three live counts, each a door.** Invoices today, returns today and open shifts are chips that
  open the screen that owns each one. Every count comes from the same rows those screens list, is
  scoped to the cashier's own records when his role is own-records, and a chip is only drawn for a
  screen the person may open.
- **The week behind it.** The seven-day sparkline stays, now in the band's side column with its own
  maximum printed, because the day's figure means nothing without the week it sits in.
- The band's top rule is the same drawn rule the cards carry: inset, round-ended, its own colour.

## Slice 2 of the interface rebuild: the charts say what they measure

- Every chart card carries a caption under its title that names the measure and the money:
  «قيمة المبيعات في كل ساعة · ج.م», «قيمة المبيعات لكل طريقة دفع · ج.م», «قيمة المبيعات يومًا بيوم ·
  ج.م», «حصة كل قسم من قيمة الأسبوع · ج.م», «قيمة المبيعات لكل صنف · ج.م», «عدد الأصناف في كل حالة».
  A ring of colours with no measure is decoration.
- Every bar carries its own reading: a compact value under the hour (1.2k, 63k) and under each day of
  the week, so the chart is measured without a tap. The exact figure stays on the tap.
- The donut legend now carries three things per row - the name, the amount and the share - and its
  rows are 44px, so the legend is the chart's table rather than a key to it.

## Slice 3a: the money cards carry four layers

Each money card now holds: its label and share chip, the figure, the comparison against the same hour
yesterday, and its own seven-day line.

- **The comparison is honest about its baseline.** A percentage is printed only when yesterday is at
  least a thousand pounds and today is within twice it; otherwise the difference is named in pounds.
  The first pass printed «+4344%» against a 1,300-pound baseline, which is a bug on screen, not a
  result. The rule lives in `deltaFor` on the home page.
- **The line is the card's own series**, seven days of that method's payments from the same rows the
  card prints, with a quiet day drawn as a real zero.
- The share bar was removed: it repeated the percentage chip. The sparkline takes its place.

## Slice 3b: the latest operations block

- The invoices list became a named block: a tinted header strip that carries «أحدث العمليات» and one
  «الكل» link to the ledger, with the list inside its own padding. The strip belongs to the list.
- Every row prints its state as a pill - «مدفوعة», «آجل», «ملغاة» - so a voided invoice cannot be
  read as a settled one at a glance. The state comes from the sale's own status and the payment
  methods on the row, never from a guess.
- The filter chips and the search box stack on a phone instead of sharing a line: side by side the
  chips ran past the card's edge and the last one was clipped to a stub.
- The tap-target floor: the home screen had 17 targets under 44px at 390 and 16 at 1440 before this
  slice. After it, the same measurement reads 1 and 0.

## The home screen's second shape, on his order

- **The four shortcut cards are gone** (cashier, stock, availability, shifts). They were doors to
  screens the dock already carries, and they took the place of the thing the screen exists for.
- **What needs a decision is one line that moves.** An icon names the block, and beside it a strip
  carries each live count as a door - the shelf's short items, what is out, what is near expiry, the
  shifts still open. It moves only when there is more than one thing to say, it stops under the
  pointer and on focus, and with reduced motion it is a still row you can scroll. Counts that are
  zero are not carried at all, and the counts a role may not see are never built into the list.
- **Four charts in one row on a laptop**, in his order: the last seven days, sales by category,
  today's best items, the shelf's state. Two by two on a tablet, stacked on a phone. The hours chart
  and the payment split keep their own row under it.
- **The ledger takes the page's width.** «أحدث العمليات» is now full width above the two stock lists
  instead of sharing a column with them.

### Three defects he caught on the 1440 frame, and what they were

- **The strip was stranded in a full-width row.** It is now as wide as what it carries and sits at
  the row's start - the icon at the right edge in Arabic, the strip flowing left, the empty space at
  the end of the row. Measured: right edge 1215px on a 1440 page, which is the content column's own
  edge.
- **The four chart cards ended at four different heights inside their boxes.** The row now sizes to
  one height (599px for all four, measured), and each body fills what it was given: the week's line
  grows into the space, the two donuts centre in theirs, the best-items list spreads across its own.
  The second label in that card's header is gone - the caption under the title already names the
  measure - and a product name now owns a whole line, so it wraps instead of being cut to «…».
- **The hours chart took two thirds of the page for two bars.** The row is now two equal halves, and
  the plot is only as wide as the hours it carries (a bar's width plus its gutter), centred under its
  axis. A two-hour day no longer draws an empty field.

## Quick actions, and the best items as a section

His second pass on the home screen, in his words: «إجراءات سريعة» instead of «محتاج تدخلك», across
the page's full width; «أفضل الأصناف اليوم» a section across the page instead of a quarter of a row;
the payment-method card gone; the four charts one row of آخر 7 أيام · حسب التصنيف · بالساعة · حالة
المخزون; the four money cards one row.

- The block is named «إجراءات سريعة» / "Quick actions", with its hint at the other end of the header,
  and the band under it takes the page's width. When it carries one or two actions they fill that
  width as doors rather than standing at the edge of an empty surface; with more than two the band
  moves again, stops under the pointer, and is a still scrollable row under reduced motion.
- The best items of the day left the chart row: a full-width section, one ranked tile per item -
  its place, the share it took, its name in full, its bar, how many and how much. Five tiles across a
  laptop, two on a phone.
- The payment-method card is deleted. Its figures are already on the money cards above it, where
  each method prints its own amount, comparison and week; a second donut of the same three numbers
  was a repeat, not a second view.
- The hours chart took its place in the four-chart row, and the four money cards stay in one row.

## The permission editor's ceiling is drawn, not refused

A person editing permissions sees, before the click, what he may not hand out: a cell for a
permission he does not hold himself is inert, faint, and carries its reason on hover and to a screen
reader. The dialog says it in one line - how many permissions are outside his own - so the ceiling is
a fact on the screen rather than a refusal after the save. The role picker refuses the owner role to
anyone who may not hand it out, and the server still refuses every one of these on its own: the
ceiling is drawn because a refusal that arrives after the click is a bad answer, not because the
server trusts the screen.

## The sales screen reads like the home ledger

One list component for both screens: the invoice rows a person learned to read on the home screen are
the same rows here - serial, branch and time, the amount, and the pill that says whether the invoice
is settled, on account or voided. The block carries the same named strip, the period is four 44px
tabs, and the shown total sits under the list. The phone keeps the state pill: it used to be a table
column that vanished under `sm`, so a voided invoice read like a paid one on a phone.

## The stock screen: a named shelf, and a cost that is missing is not a zero

The shelf block is named once, the way the ledger and the sales list are, with the count of rows it
is showing; the phone's «التفاصيل» is a 44px row and the three expiry filters are 44px tabs.
The header used to print «0.00 ج.م» of stock value over 362,604 units, because the opening stock was
counted without a cost. A counted shelf whose cost has not arrived is unpriced, not worthless: the
header says «غير مسقّرة» now, the same way the branch cards already did.

## Two things the stock frame showed, and one correction

- **The blank band in the table was the row stagger, not missing data.** Rows 1-8 animated in with
  `both` fill and delays up to 0.14s, so for a fifth of a second the first rows were half-drawn and
  the later ones blank. A table body now settles in one 0.16s fade with no per-row delay: measured
  opacity 1 on the first ten rows in both themes.
- **The expiry column was telling the truth.** All 3,666 batches are opening stock with no expiry on
  file, so the badge held a date that did not exist and drew as an empty coloured dot. It now reads
  «بدون تاريخ انتهاء». The missing expiry is his data to supply, not a rendering fault.
- **A correction to my own report:** the cost is not NULL, it is 0 on every batch. The header's
  «غير مسقّرة» still stands (0 is not a cost), and the row's cost cell now prints «—» rather than
  «0.00 ج.م», which read as a price.
- The catalogue's ready toggle was a 28px dot on 623 cards; the dot stays 28px and the button around
  it is 44px, so the art is unchanged and the target is a thumb's.

## Two zeros on a branch card, and a share that has nothing to divide

A branch card's headline slot holds the branch's stock value, and two different zeros were both
falling through to a printed currency figure:

- **A branch holding units whose cost has not arrived** is unpriced: the card says «غير مسعّرة», as
  the header does. Unchanged.
- **A branch holding nothing** (مدينتي, التجمع الخامس: الكمية 0) has nothing to value, so it says
  «لا يوجد رصيد» with the reason on hover. It used to print «0.00 ج.م», which read as a price of
  zero for a shelf that was never counted. Only a branch with a real cost prints money now.

The percentage badge and share bar went with it. When the cost is missing, every card divided by a
total of zero and all nine read 0% while seven of them held 60,500 units each. A share of an
unpriced shelf is not a fact, so a card carries a share only when the figure behind it is real; the
«كل الفروع» total keeps its full bar because a total is 100% of itself.

## The till's phone rail: 44px set where the last rule lives

The two rail chips measured 41.6px on a phone. The `min-h-11` utility on the element was not the
rule that won: a `@media (max-width: 767px)` block for `.pos-hero.pos-stage` sets
`min-height: 2.6rem` on the same buttons, and a media query later in the sheet beats a utility
class. Adding another class on top would have lost the same way. The height is 44px in that block
now, the label steps from 9.6px to 10.88px with it, and the search field beside them — 41.6px by the
same rule — is 44px too. The rail is a grid, so the row grows without pushing the field off the line.

## The header's search field was the last thing under 44px

Every earlier 44px sweep counted links, buttons and summaries, so the app's own search field slipped
through at 40px on both widths — the one control a thumb reaches for first. Both the desktop field
and the phone's are 44px now, and the sweep counts inputs as well.

## The pharmacist role: 25 of 41, read by the work

The role is built from what a pharmacist does at the counter, not from the menu: selling, the
prescription, the batch and its expiry, controlled items, returns, stock across branches, purchase
requests, patients, and his own shift and reports. It holds 19 permissions the app enforces and six
this order requires that the app does not have yet — prescriptions, holding an invoice mid-sale,
picking the batch, dispensing a controlled item, reading the controlled register, and raising a
purchase request.

Those six are in the catalogue with `pending: true`, counted in every group («2 قيد البناء»), shown
inert in both readings of the matrix, and refused by the server: `ALL_PERMISSIONS` does not contain
them, so a role cannot hold a cell whose behaviour does not exist. A granted cell that does nothing
is the thing the matrix rule forbids.

The editor now has two readings of one catalogue: **حسب العمل** — the nine groups of the job, each
permission with its own line in Arabic and English and the count stated per group — and **حسب الشاشة**
— the existing screen × action grid, unchanged. The work reading is the default, because it is the
one a pharmacist or an inspector can read.

The role was upgraded in place on production (13 → 19 permissions, same `pharmacist` key, the
صيدلي تجريبي assignment untouched, an audit row recording the change) rather than a second pharmacist
role being created: two roles with the same job and different counts is a confusion nobody needs.

## Two defects in my own frame, before it went out

- **The action bar sat over the list.** The dialog scrolled as one block with a sticky footer, so the
  heading of the next group read through the gap between «إلغاء» and «حفظ». The dialog is a column at
  every width now: the list scrolls inside it, the bar sits under the list on a solid surface, and the
  last group can be read to its final line.
- **The group count mixed two numbers into one sentence.** «1 من 1 · 1 قيد البناء» reads as "1 of 1 is
  under construction" while the row below it is granted. The count and the pending chip are two
  statements now, in every group that has unbuilt permissions, never joined by a separator.

## pos.batch: the refusal lives on the server

The permission is real now. Three rules, all enforced in `POST /api/sales` rather than on the screen:

- A line that names a batch from a role without `pos.batch` is refused with `403 batch_choice_forbidden`.
  The sale still goes through on FEFO; the cashier simply cannot steer which box leaves the counter.
- A named batch that has expired is refused by name — `409 batch_expired:<batch_no>` — instead of being
  silently swapped for another batch, which is what the code did before. A cashier holding an
  out-of-date box has to see that it is out of date.
- A batch that does not exist at this branch for this product is `409 batch_not_found`, not a silent
  fallback.

Proved on `pharma_qa` with four calls to the live route: owner + expired batch → 409
`batch_expired:QA-EXPIRED-1`; cashier + named batch → 403 `batch_choice_forbidden`; cashier on FEFO →
200; owner + valid batch → 200. The test batch was created in the QA copy and deleted after the run.
The till no longer offers an expired batch in the picker, and a role without the permission reads
«اختيار التشغيلة مش من صلاحيتك — الصرف بالأقرب انتهاءً» on the line instead of losing the control
without a word.

## prescriptions.write: the invoice carries a prescription only from a role allowed to record one

The two fields existed on the till for everyone and were sent with every sale; nothing decided who
could put a prescription number on an invoice. The rule is on the server now: a sale carrying
`prescription_no` or `doctor_name` from a role without `prescriptions.write` is refused with
`403 prescription_forbidden`, and a role without the permission reads on the cart panel
«تسجيل الوصفة مش من صلاحيتك — الفاتورة تخرج بدون رقم وصفة ولا طبيب» instead of two inputs that
fail the sale at the end.

Proved on `pharma_qa` against the live route: cashier + prescription → 403; cashier without → 200;
owner + prescription → 200 and the row saved with `prescription_no` and `doctor_name` on it. On the
screen: the cashier's cart panel shows the denied line and neither input; the owner's shows both.

## sales.hold: a held invoice is parked, not emptied

The «تعليق السلة» button emptied the cart — a clear button wearing the word hold. A held invoice is
the counter's own memory of a basket in the middle of a sale, so it lives on the device: up to twenty
parked baskets with their prescription and customer, a list showing each one's item count and the
time it was parked, and «استكمال» to bring it back. The permission is real: without `sales.hold` the
button is replaced by «تعليق الفواتير مش من صلاحيتك».

Measured on the local build against pharma_qa: owner, cart 1 → hold → cart 0 and the list reads
«فواتير معلّقة · 1 · صنف واحد · 13:38» with `pharma-held` written (379 bytes) → resume → cart 1 and the
list empty. Cashier: no hold button, the denied line in its place, cart untouched.

## purchases.request: a requester raises a draft, a manager turns it into an order

The status is decided by the permission, on the server, never by the body: a role with
`purchases.manage` creates an `ordered` purchase, a role with only `purchases.request` creates a
`draft`, and receiving is still `purchases.manage`. Reading the list is `purchases.view`; the panel
hides the receive action and labels the create button «طلب شراء» for a requester.

The request is stored as `draft` rather than a new `requested` state because the table's CHECK
constraint allows only draft, ordered, partial, received and cancelled. Adding `requested` is a schema
change on production and waits for authorisation; the UI reads «طلب شراء (مسودة)» for that state so the
screen tells the truth about what is stored.

Proved on `pharma_qa` against the live route: pharmacist → 200 with the row at `draft`; owner → 200 with
the row at `ordered`; pharmacist attempting to receive → 403. Test rows deleted afterwards.

## Controlled and narcotic items: a flag, a register, and one setting

- `products.controlled` is `none | controlled | narcotic`, default `none`, so every existing row stays
  an ordinary item until someone marks it.
- `controlled_register` holds one row per dispense: branch, product, batch, sale and sale line, quantity,
  schedule, who dispensed, when, patient, prescriber and prescription number.
- `settings.controlled_requires_approval` is `{"on": false}`. With it off the pharmacist dispenses and
  the register is the control; with it on the dispense is refused with
  `409 controlled_needs_approval:<item>` until a second hand releases it.

The rule is on the server: a line whose product is controlled needs `controlled.dispense`, refused with
`403 controlled_forbidden:<item>` by name, and the register row is written inside the same transaction
as the sale line, so a dispense cannot exist without its record.

Proved on `pharma_qa`: pharmacist dispense with the flag off → 200 and a register row (narcotic, qty 2,
patient «مريض تجربة», prescription RX-CTRL-77); cashier → 403 `controlled_forbidden:بيديكال 100مل شراب`;
flag on → 409 `controlled_needs_approval`; the register page reads for a role holding
`controlled.register` and redirects a cashier to the home screen; the nav shows the register to the
pharmacist and not to the cashier. Test product reset to `none` and the test shift closed afterwards.

## The customers screen on the same system as the shelf and the ledger

The list is a named block with its count, like the shelf and the sales ledger, and it gained the one
column it was already fetching and never showing: **آخر زيارة**, the customer's last invoice, with
«لم يزر بعد» for someone on the list who has never bought. A pharmacy's customer list is a list of
people to bring back, so the last visit belongs beside the balance. The phone card carries the same
line. Measured at 390, 1440 light and 1440 dark: 0 horizontal overflow, 0 targets under 44px, 0 console
errors. The frames were taken on `pharma_qa` with six sample customers, marked `QA` in their notes so
the screen shows its own «تجريبي» badge, and deleted afterwards.

## The reports split: stock without money, money without stock

There was one reports permission, and it opened the money report — so the storekeeper could not be
given any report without also seeing the shop's takings. There are two now:

- `reports.stock` opens **تقرير المخزون** (`/ar/reports/stock`): units on hand, batches, near-expiry,
  expired, the items under their minimum, and the batches inside the 90-day window. No money figure
  anywhere on it.
- `reports.branch` keeps the money report exactly as it was: sales by branch, payments, top items,
  receivables.

Proved on `pharma_qa`: the storekeeper opens the stock report (units 61,098, batches 611) and is
redirected to the home screen from the money report; the nav shows the stock report to the storekeeper
and not to a cashier; the owner opens both.

## The stock report says which shelf it is counting, and cannot print money

Two numbers on two screens with different scopes is how a real disagreement starts, so the stock
report's header now names its scope — the branch name, or «كل الفروع» for the owner looking at all of
them — above its four figures.

It also counts the same thing the stock screen counts: active products, non-test branches. The figures
reconcile — all branches 362,597 units across 3,630 batches; the storekeeper's own branch 60,498 across
605; the 3,666 batches in the table include 36 belonging to 11 inactive products (3,566 units) which
neither screen counts, because an inactive product is not stock you can sell.

The money split is enforced by the permission (`reports.stock` opens this page, `reports.branch` opens
the money report) and kept honest by a check that fails the build if a currency string ever appears on
this page for a storekeeper: `scripts/qa/stock-report-no-money.mjs`. That is the piece that protects
the split if someone later adds a cost column to a batch row.

## The production domain moved by itself once. It cannot now.

On 26 Dec the Vercel project had `autoAssignCustomDomains: true`, which means every deployment Vercel
built with `target: production` took `pharma-phi-three.vercel.app` on its own. `gitProviderOptions`
already had `createDeployments: disabled`, so pushes were assumed to be inert; the domain assignment is
a separate switch and it was on. Two pushes therefore promoted themselves: the link served a build that
selects `products.controlled` for about seven minutes before the column existed in his database, which
would have failed every sale attempted in that window. None was attempted — production had no open
shift and no sale in the 90 minutes around it.

The switch is now **off**, so a build no longer takes the domain by itself: the alias moves only when
someone moves it. If anyone ever turns `autoAssignCustomDomains` back on, this is what it cost.

The alias is verified by reading `GET /v4/aliases/pharma-phi-three.vercel.app` and comparing the
deployment id, not by health returning 200 — a green health check on the wrong build is how a stale
link hides. The two routes that exist only after `7dbd98e` (`/ar/reports/stock`, `/ar/controlled`)
return 404 on it, which is a second, page-level proof of which build is serving.

## The till's shelf is named and counted

The shelf is a named block like every other list in the app: the current category or «كل الأصناف», and
the count on screen against the count on the shelf («60 / 623»), in Latin digits and isolated LTR. The
rest of the till work in this batch is the permission layer: the batch picker, the prescription fields
and the hold button each have a denied line for a role that lacks them, and the parked invoices list
sits under the cart. Measured at 390, 1440 light and 1440 dark: 0 overflow, 0 targets under 44px, 0
console errors.

## The receipt's contact lines and the cashier's landing page are switches, not guesses

Two questions were open with the owner and neither is mine to answer: whether the branch address and
phone belong on the customer's receipt, and whether a cashier should open on his own day or straight on
the till. Both are now switches on one screen, `/ar/settings` (الإدارة ← إعدادات المتجر), saved to the
`receipt` and `cashier_landing` settings keys and audited with what changed, because "receipt settings"
alone tells a later reader nothing about why yesterday's receipts had no phone line.

- **Receipt** carries `show_address` and `show_phone`, both **off by default**. Off is the shape the
  till printed before this change, so nothing lands on a customer's paper until he turns it on. The
  address is each branch's own stored address, and the wording is his to type: the header and footer
  fields on the same screen feed every receipt surface.
- **One setting, four surfaces.** The receipt card at the till, the 80mm raster the USB printer gets,
  the browser print, and the receipt page a manager opens later all read the same value. Before this,
  the till's receipt printed the branch name only while the receipt page printed the address and phone
  unconditionally and ignored the footer — two documents with the same number on them that disagreed.
- **A phone prints only if it could be dialled**: eight digits or more after stripping punctuation. His
  branch table holds `0100`, `015555`, `0177777`, `0133333`, `0166666` and two blanks, so with the
  switch on every branch shows «الرقم ناقص» and no phone line prints until he fills real numbers. Four
  digits under a pharmacy's name is worse than no line, and the customer is who would notice.
- **Cashier landing** is `today` (default) or `pos`. It applies to counter roles only: the owner and a
  manager always open on the home screen, because their first question is never a sale. The choice
  travels back with the login response, so the form cannot bypass it.

The receipt settings travel with the catalogue in `/api/bootstrap`, so an offline device prints the
same document as an online one.

A build failure taught the shape: the pure helpers (defaults, the phone test, the contact filter, the
landing choice) live in `lib/shop-settings.ts`, and the database read lives in
`lib/shop-settings-server.ts`. Importing the reader into a client component pulled `pg` into the
browser bundle and failed `next build` with `Can't resolve 'tls'`.

## Testing note: the dev server cannot hydrate

`next.config.ts` sends `script-src 'self' 'unsafe-inline'` with no `unsafe-eval`, which the dev
bundler needs. Under `next dev` the page renders and never hydrates, so clicks do nothing and no error
is printed. Any interactive check has to run against `next build` + `next start`; a passing render in
dev proves nothing about a button.

## Foreign commit b85218c, and how the phone density landed on top of it

A commit from the other builder landed on main while the phone-density work was in flight:
`b85218c Fix camera policy, stuck sync ops, login lockout and card-only search; drop tracked backups
and throwaway scripts`. Per the standing order its code wins: the fetch was taken, `globals.css`
conflicted, its version of the file was taken whole, and the phone-density block was rebuilt on top
of it as a single self-contained `@media (max-width: 767px)` section at the end of the file, so
nothing of theirs was reverted and nothing of ours was silently dropped. Every rule in that block is
inside the phone query, so the desk and the wide layout are untouched. The rebase is `1470ac9`.

The conflict is not reported as a blocker: the work continued, and the build, the till and the shift
window were re-verified on the rebased tree rather than assumed.

## A scanned barcode on the items screen (2026-12-26)

One handler serves the camera and any wedge scanner, and a code ends in one of two places and
nowhere else. A code the catalogue already carries opens that item's card and its editor; a code it
does not carry opens «صنف جديد» with the barcode and code filled and everything else empty. The
alternative - always opening the form - would let a shop create a second row for a barcode it
already stocks; the alternative of inventing a name from a barcode is not a decision a system can
make honestly. The SKU is a lookup key as well as the barcode, because a scanner is often configured
to send the shelf code.

## The sale is a window inside the till (2026-12-26)

The cart and the payment step are one floating window at about half the screen area (54vh on a
phone, 60vh on a laptop), with no dim and no blur, so the shelf and the search stay readable while a
sale is rung up. The order that made it a full-height sheet was replaced by his own: a full screen
hides the system he is selling from. The list scrolls inside the window and the total and the
collect control hold its bottom edge. The payment step is the same window rather than a second
overlay, portal'd to the page so it sits in the screen and not inside the cart's own box.

## The cart window stays at half the screen (2026-12-26)

His order is a window at about 50% of the screen, and it stays there: 56vh on a phone (52.6% of the
area), 62vh on a laptop. At that size a phone shows two whole cart lines. Three would need the
product name cut to one line, and a cut name is worse than one fewer visible line - the list
scrolls inside the window and the money and the collect control never move. The lever, if he ever
wants it, is the window's share, not the name.

## A scanned code the catalogue does not know (2026-12-26)

No public source keys Egyptian pharmacy barcodes: a search for the code on the carton he photographed
returns nothing but generic barcode-lookup homepages, and the manufacturer's own page is keyed by
slug, not by GTIN. So the catalogue learns: the scan opens the new-item form with the code in it and
says in plain words that this code is not in the catalogue yet, and saving binds the code to that
record for every branch and every device. Nothing is fetched, guessed or invented.

## Scan codes are stored as printed, and a bad check digit is not a new item
A decoder can hand back a different digit string from the one printed on the pack: the carton photographed
by the owner carries 6224009387069 (13 digits, valid GS1 check digit) and the form captured 62240009387069
(14 digits, check digit fails). `cleanScan` keeps the digits as read and drops a leading packaging zero only
when what remains carries a valid check digit; `scanVariants` widens the lookup (never the stored value) so a
carton bar still finds its shelf item. A standard-length numeric read whose check digit fails is held with a
plain Arabic sentence and two ways forward (scan again, or keep the code as read) instead of opening the
new-item form, because a corrupt barcode saved against stock binds nothing.

## The cart is a centred window, and the phone keeps its width
The owner ordered the cart panel at 60% of the viewport, centred on both axes. On the laptop that is
literally 60% of the width (864 of 1440) and 60% of the height. On a 390 phone, 60% of the width is
234px, which cannot hold a sale line with a name, a quantity and a price, so the phone keeps 60% of the
height and takes the width it needs: `min(92vw, max(60vw, 21rem))` resolves to 336px there and to 864px
at 1440. Same panel, same motion, same content at both widths.

## The laptop menu gives up row height, never items
Settings is the last item and has to be reachable without a scroll, so on a pointer screen the menu rows
shrink with the screen's height (32px under 1120, 29 under 1000, 27 under 920, 25 under 860, 23 under 820).
Nothing is reordered, nothing is dropped, and the phone keeps its 44px rows because a thumb needs them.
Measured: at 1440x900 the menu is 753px of content in a 753px column, settings fully visible.

## The cart row belongs to the working area, not the whole screen
The laptop cart is one row flush with the bottom edge, but it stops where the side menu starts, so the
menu keeps its own foot and the account card is never covered. Its inline-end is the menu's measured
width (the rail folds), not a guessed constant. The page reserves the row's height as bottom padding, so
the last row of cards and «عرض المزيد» stay clear of it at the end of the scroll.

## Settings is the last row of the menu, under one label
The administration group prints its label once and settings is its last child, after سجل النشاط,
followed by the account card. The duplicate label came from settings being rendered in a block of its
own after the groups; the fix reorders nothing the owner did not order and prints nothing twice.

## The WhatsApp icon follows its anchor
Its anchor on a phone is the bottom bar, which is on every screen, so it floats there everywhere. On a
laptop its anchor is the till's cart row, which exists only on the till, so a laptop shows the icon on
the till and nowhere else: a pinned icon on a settings page only covers the card underneath it. The
number stays reachable everywhere - in the phone's icon, and in الهوية on the settings page.

## 27-12 · InstaPay and the payment-method rule
The till offers four ways to pay (cash, card, wallet, إنستاباي) and the drawer adds the customer's
account (credit). The database constraint predated InstaPay and allowed only four of those five, so
an InstaPay sale passed every check and then died inside the sale transaction as a 500 the device
could only call a server error. Decision: the constraint carries exactly the methods the screen can
pick (migration 035), the sale route validates the same list before the transaction opens and
refuses an unknown method with a 400 the screen can print, and no method is ever coerced to cash —
a payment recorded under the wrong method is a wrong till, not a failed sale.

## 27-12 · Tawasul's transport
No socket can be held on this host, so تواصل asks for what is newer than what it already shows:
one small request every 2.5s while a conversation is open and the tab is visible, one list request
every 6s, nothing at all while the tab is hidden or the device is offline, plus an immediate read
when the tab comes back. Chosen over a 3s full-thread poll (which re-sends the whole conversation
every time) and over SSE (which holds a connection per open tab on a host that bills by the second).

## 27-12 · A parked sale belongs to the drawer that is open now
A sale refused while it waited may carry a shift that has since closed. Retrying it therefore asks
for the current shift every time, not only when the last error mentioned one, so one tap from a
person is enough to put it back on the books. With no open shift it stays parked and the sheet says
why - nothing is ever swept.

## 27-12 · The floating entry is sized by the device, and it sits on the bar
The old entry was a 56px filled circle, so its mass read at 56px. A handset is half as wide as it is
tall, so the same target made the thing a sliver about 22px wide. Decision: size the drawing, not the
tap target - 88px tall on a phone, 96 on the laptop, with a target that is never smaller than the
drawing and never under 56px - and let the shadow and the shelf gutter follow it. The entry then sat
136px above the bottom edge, a void he called stranded; it now sits 8px above the bottom bar on the
phone (57px from the edge, the bar being 49) and 8px above the cart bar's line on the laptop (72px),
and the gutter is measured from the bar up: device height, the gap, and 24px of air.

## 27-12 · The cashier band carries the clock, and the state only when there is a state
A caption that says "no shift" is a sentence about an absence; the band has better work to do. The
chip now carries today's date and the time of day, live, from the device, in one horizontal line -
and it still says the shift state, with its dot and one word, whenever a shift is open, because a
screen that hides a running drawer is worse than a screen that hides nothing. The state word is not
printed when there is no shift: the clock alone is the honest reading of "nothing open".

## 27-12 · A basket is a handful of statements
The sale path read the product, its price and its batches per line, then wrote the shelf, the
allocation and the movement per batch per line - nine round trips a line inside one transaction, and
a 30-line basket took 189 statements and 13.1 seconds against a function timeout of ten. Decision:
read the products, the branch prices and the batches once, lock the batches once in a stable order,
decide FEFO in memory, and write the shelf, the allocations and the movements in three statements.
Measured after: 45 statements and 3.7 seconds for the same basket, with the database ending in
exactly the same rows - proved by running the same basket through both builds and diffing the result.

## 27-12 · Money is not offered before it can be taken
The payment window showed the four method tiles and the quick amounts even with no shift open, when
the confirm refuses the sale outright. With the shift warning and its float field above them, the
body had 151-167px to hold tiles, chips and the tendered field in a 540px sheet, so something had to
be cut - and the field, the last thing a cashier touches before taking money, was what got cut.
Decision: with no shift open the window shows the float field, its open-shift button and the
tendered field; the method tiles and the quick amounts are held back and arrive with a short
collapse-and-fade transition the moment the shift opens, with the field's scroll-into-view watching
the shift so it stays whole as they arrive. The sheet keeps the 60% size it was given, and the
reason the controls are absent is on screen in the warning row. The common case - a shift open - is
untouched: 283px of body, nothing scrolled, the same four tiles in one row.

## 27-12 · The day band is a light surface that holds dark instruments
Two orders in one hour set this rule. The first made the day hero a light band: a white-to-faint wash,
one hairline and the watermark, with the title in one ink - no gradient, no shadow, at every width.
The second said the content inside that band goes dark. So the band is the light element and the
instruments on it are solid deep navy: the shift chip, the two filter controls and the search field,
with white ink, a light placeholder, a light magnifier and an inverted focus ring.
Decision: the two dark shapes never collide - inside the dark field the scan key becomes a light pane,
and because its bars were painted by a fixed white gradient they are painted navy on that pane, with
the crimson laser keeping its own line. Every rule is scoped to the light theme, so the night band -
dark surface, glass chip, ink controls, white bars - is untouched. The chip is a pill in this mode and
therefore may not shrink below its own words: at 768 the flex row had squeezed it and the time spilled
onto the light band as white ink.

## 27-12 · The day band is framed, its navy is one step calmer, and its marks are a rhythm
Third order on the same band. The navy it carried read as black against the light page, so every navy
in the day palette moved one step: the chip and the two filter pills from #16335f/#0c234e to
#2b4a74/#223c63, the field from #1d4076 to #34527f, the pressed states with them, and the chip's
secondary ink lifted to #d6e2f4 to hold its 6.87:1. White ink stays. Night is untouched - the order
says night stays as it is, and the night surface was never the complaint.
The band had no edge: it bled into the page. It is now a card at every width - a 1px #cbd9ec border
over the page's rgb(244,245,250), a soft two-step shadow and the radius it already had, inset 8px on
a phone and 32px on a desk, so the page shows around it.
The watermark was scattered: four coloured marks at three sizes and two opacities, and at 768 they
landed against the title. It is now one rhythm: monochrome, one size, one opacity (.2), equal pitch,
positioned in the free span between the chip and the title rather than across the whole band - four
marks at 1440 (30px, 107px pitch, 206px clear on each side), one mark at 768 (26px, 40px clear on
each side) because two would crowd the title, and none on a phone where any watermark reads cheap.

## 27-12 · The frame is a dark drawn line, and the marks are alive
He rejected the pale hairline twice: the edge was not defined on his phone, and the effects were dead
("حيوي وحي"). The frame is now the hero's own navy - a 1px line in the chip's tone, a light line just
inside it, and a shadow deep enough that the band sits on the page as a panel - and night keeps its
own treatment, a light hairline on the dark band with a deeper shadow under it.
The marks moved from a static row to a live layer: one duotone in the blue-teal family, drifting on a
19-26s cycle, breathing between 55% and 100% of their opacity, and parallaxing on the pointer through
the translate the base rule already carried, so nothing new moves layout. Everything is transform and
opacity only, and prefers-reduced-motion gets the same marks, still and fully visible.
At 390 there is no free width for a mark: with a shift open the chip and the title leave 20px between
them, so an icon there would sit on the title. The phone gets light instead - two soft blue and teal
glows in the band's corners that drift and breathe under the surface - and one mark that is fully
covered by the chip when the shift is open and shows in the gap when it is not.

## 2026-12-27 — Server and database moved to Frankfurt

The users are in Egypt and both halves sat in us-east, so every request crossed the Atlantic. The
functions run in `fra1` (`vercel.json`) and the database is the Neon store `pharma-fra-db`
(eu-central-1); they have to move together, since splitting them costs more than the distance saves.
The previous database (the `pharma` database inside `mojah-db`) is kept untouched as the fallback.

## The navy cashier hero reaches the phone (01-01)

The navy band and its colour marks shipped for laptop and desktop, so a phone in day mode
still opened on the pale day hero and the update read as "nothing arrived". Two earlier
orders pull against each other here: the day hero as a light surface (16:12) and the navy
band as the cashier's own hero (the newest push). The newest direction wins, applied at
every width: one hero, one family, both themes. On the phone the marks take a strip of
their own above the title row, because the row itself has no free run - with a shift open
the chip and the title leave about 20px between them, and a mark there would sit on the
word, which he has rejected twice. The band grows by 24px on a phone; the shelf still
starts inside the first screen. If he wants the day hero light again, it is one block in
globals.css, scoped to the phone.

### The band covers 768 to 1023 as well (01-01)

His phone reads the site in Chrome's desktop-site mode, about 980 CSS px wide. That width fell
between the phone rules (767 and below) and the desk rules (1024 and up), so it still opened on
the pale day hero. The band, its white title, the glass search row and the mark strip now cover
every width below 1024, and the desk rules keep 1024 and up unchanged. The page also carries a
build meta tag (the commit SHA) so a browser holding an old worker can be told apart from one on
the new build without guessing.

### The marks are the 26 December set, bright, at every width (01-01)

He sent the 26 December band as the reference: five large colour marks in the band's free run.
Below 1024 the band had been carrying pale line art instead, which read as an empty band. The
colour set (DNA, stethoscope, bottle, capsule, bowl) now ships at every width with its own fills,
no filter and no dimming: five of them in the free run between the chip and the title from 768 up,
three of them in a strip above the title row on a phone, where the row has no free run once a
shift is open. Measured at 390, 768, 980, 1024, 1280 and 1440: no mark touches the title, the chip
or the search row, and no width scrolls sideways.
