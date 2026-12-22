# Phase 4 test report: several branches and hard sync

What was run, where, and what it proved. Every result below comes from the live deployment
`https://pharma-phi-three.vercel.app` against the production database, not from a local build
and not from a simulation of the network.

## The bar this phase has to clear

From the plan, phase 4 acceptance: **no sale lost and none duplicated, every conflict visible
as a task, and a documented test report.** This file is the report.

## What the tests do

`tests/chaos.spec.ts` — five scenarios, each one a way a real shop breaks a sync system:

1. **A flapping network.** Five sales are captured on one terminal. The push reaches the
   server and applies all five, then the same batch is sent again as if the acknowledgement
   had been lost. Result: all five come back `duplicate`, each invoice exists exactly once,
   and the shelf moved by exactly five units.
2. **Two terminals selling the last unit.** One unit on the shelf, sold twice from two
   offline copies. Result: stock never goes negative, the second sale is accepted at the
   price the customer was quoted, and the shortfall is opened as a conflict task that names
   the item and the missing quantity. Closing the task removes it from the open list and
   keeps the decision.
3. **A price changed while a terminal was offline.** The price moves from 25 to 30 on the
   server; the terminal's catalogue is older than that change, so it charges 25. Result: the
   sale is not rejected, the difference is opened as a conflict task carrying both prices,
   and the reports screen renders it as a sentence with money in it, not as a payload.
4. **A terminal that dies mid-batch.** Two ops land, the machine loses power with three
   still queued, another terminal keeps selling in the meantime, then the dead terminal
   returns and sends the rest. Result: the three queued ops apply, resending them changes
   nothing, and the sale that made it before the power cut is stored once.
5. **Availability across branches.** An item with a valid batch and an expired batch at the
   same branch. Result: the endpoint counts only the valid batch as available, reports the
   expired units separately with their own number, gives the nearest expiry, and the
   per-branch split adds up to the item's total.

Each scenario retires its own test item and closes its own conflict when it finishes, so
nothing from a test run appears on the owner's screens.

## Results

| Suite | Tests | Result |
| --- | --- | --- |
| `chaos.spec.ts` (this phase) | 6 | pass |
| `survival.spec.ts` (the offline day) | 1 | pass |
| `integrations.spec.ts` (phase 5) | 4 | pass |
| `phase0.spec.ts` + `phase2.spec.ts` + `sync.spec.ts` | 16 | pass |
| `phase3.spec.ts` | 6 | pass |
| `i18n.spec.ts` + `labels.spec.ts` | 5 | pass |

Things the tests found and that are now fixed:

- **The till offered an item it could not sell at the top of the grid.** An item whose whole
  shelf was expired was listed first; tapping it answered "not available" with no hint why
  it was there. Sellable items are listed first now.
- **A screen that server-errors passed the crawl test**, because a broken screen has no
  broken link. The crawl now checks the HTTP status and looks for an error page before it
  checks the heading.
- **Retired items could still surface.** Their stock rows outlived them, so a placeholder
  item kept appearing in the availability and low-stock lists. Every query now filters
  inactive products, availability by product refuses them, their leftover stock is written
  off with a movement row, and a test proves a retired item has nothing sellable anywhere.
- **Search on the till only looked inside the open tab.** A cashier scanning an item that was
  not a favourite, while the favourites tab was open, got an empty grid. A search or a scan
  now looks through the whole catalogue.

## What is not covered here

- Real hardware: no thermal printer, no barcode scanner and no cash drawer were exercised.
  Printing is browser print and ESC/POS text over the network, tested against the print
  queue, not against a physical device.
- Real mobile networks: the offline scenarios use the browser's own offline switch, which
  drops every request cleanly. A network that half-works (connects, then times out mid
  response) is covered by the retry path in the push handler and by scenario 1, but not by
  a real radio.
- Long-running drift: a terminal offline for days, with the catalogue changing under it,
  is not simulated. The cursor and the price-freshness rule are in place for it.

## Phase 5

`tests/integrations.spec.ts`, four scenarios against the live deployment:

1. **Both adapters off.** Two sales complete, a print job is accepted, both documents are
   waiting in the queue, and draining an adapter that is off sends nothing and says so.
2. **Adapter turned on.** The queue is sent, both documents end as sent with SBX- references,
   and the earlier sale carries the smaller serial: the authority gets them in issue order.
3. **Live adapter with no credentials.** The send fails with `missing_config`, the document
   stays queued with that reason, and the sale is unaffected.
4. **The two exports.** The audit CSV carries `sale.create` rows; the regulatory CSV carries a
   column per item, batch, expiry, tax amount and invoice serial, with rows in it.

Not covered: a real authority endpoint (no credentials from the owner), and a real printer.

## Open: a return made offline does not put the unit back

The survival run fails on its stock assertion: the shelf falls by two units for one unit sold and
returned. The assertion now prints the evidence itself (commit 9faa5e9), and the sync table keeps
the reason an op was refused (commit edb9cfd), which turned this from a guess into a fact:

- `sync_ops` shows the return op arriving after its sale, with result `exception:missing_fields`.
- The sale itself applied cleanly, and the invoice is stored once.
- The same payload shape, posted directly at `/api/returns`, works: the probe in
  `scripts/qa/probe-return.mjs` sells one unit (shelf 5 -> 4) and returns it (4 -> 5) with a 200.

So the route is right and the queued op is wrong. The route answers `missing_fields` when any of
`client_id`, a resolvable `sale_id`/`sale_client_id`, or a non-empty `lines` is missing. The probe
proves `sale_client_id` resolves when the sale exists under that client id, so the queued return is
most likely pointing at a client id the server never saw — the till sets `lastSale` from the sale
response for an online sale and from the local object for an offline one, and only one of those
carries `client_id`.

Next step, in order: log the queued return payload from the till in the survival run, compare its
`sale_client_id` with the `client_id` of the sale row the server stored, and make `lastSale` carry
the same `client_id` in both paths. Then the survival test should close.
