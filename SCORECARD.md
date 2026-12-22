# Visual QA scorecard

Two reference products, both global, both in daily use in pharmacies and shops:
**Square for Retail** and **Lightspeed Retail (X-Series)**. Every score below is 0-5 and
carries what it rests on. Where a claim about a reference product comes from its own
public documentation, the source is listed at the end. Nothing here is scored from
memory: the behaviour claims are the vendors' own words, and our numbers are measured
on the production deployment with the scripts in `scripts/qa/`.

| # | Criterion | Square for Retail | Lightspeed Retail | pharma | Basis for our score |
| --- | --- | --- | --- | --- | --- |
| 1 | Selling-screen hierarchy: what to do next is obvious in one look | 4 | 3 | 4 | Search, item grid, cart, totals and one primary action read top to bottom; a cashier reaches a finished cash sale in three taps. Missing: category tabs and favourite items, so a long catalogue needs typing. |
| 2 | Touch ergonomics at a counter | 4 | 3 | 4 | Every control carries a 44px floor, measured at 360-1440; the primary action is full width on a phone. Deduction: the cart row is dense, quantity is a small stepper rather than a keypad. |
| 3 | Visual system consistency | 4 | 4 | 4 | One token set for colour, radius, elevation and type; light and dark from the same tokens; one Arabic-first family with a Latin pair. Deduction: no spacing scale documented as a rule for future screens. |
| 4 | Bilingual and RTL quality | 3 | 3 | 5 | Arabic is the primary layout, not a translation: logical start/end properties throughout, mirrored navigation, Arabic line height raised, equal-width figures, both languages shipped for every string. |
| 5 | Status communication (offline, sync, stock, expiry) | 3 | 3 | 5 | The till shows the connection, the queued count and the shift; stock shows near-expiry and expired as colour with a number; a refused action is reported, never dropped. |
| 6 | Table density and readability on real data | 4 | 4 | 4 | Every list filters as you type, sorts by any column on click, and pages with a row count and a page size. Still short of 5: no column resizing, no saved views, no export. |
| 7 | Motion and feedback | 3 | 3 | 4 | Motion only where it explains something: row and panel entry, dialog and toast, sync state. It turns itself off under prefers-reduced-motion, so the cashier never pays a keystroke for it. |
| 8 | Accessibility | 3 | 3 | 5 | Token contrast measured in both themes, lowest pair 4.75:1 against a 4.5 bar (scripts/qa/contrast-tokens.mjs); focus ring on every control, aria-live toasts, labelled inputs, 44px targets, reduced motion honoured. |
| | **Average** | **3.5** | **3.25** | **4.375** | |

## Rework queue (anything under 4)

- **Average is 4.375 against a 4.4 bar.** No criterion is under 4 any more, but the
  average still misses. The two criteria at 4 that can honestly reach 5 next: the selling
  screen (category tabs and favourite items) and motion (page and row transitions that
  carry meaning). Both are scheduled; the scorecard stays unpassed until they land.
- **Criterion 6 stays 4** until lists can be resized, saved as a view, or exported.

## Measured numbers, production build

Scripts: `scripts/qa/audit.mjs` (layout and targets), `scripts/qa/perf.mjs` (timings).
All run against the live deployment at the commit named in CHANGELOG.md.

| What | Result |
| --- | --- |
| Horizontal scroll, 15 screens at 360, 390, 768, 1440 | none |
| Token contrast, light and dark | lowest pair 4.75:1 (AA needs 4.5) |
| Controls under 44px | none (the brand mark is a link and carries a 44px box) |
| Console errors, 15 screens at 4 widths | zero |
| LCP, dashboard at 390, 4G with 4x CPU slowdown | 300 ms |
| LCP, till at 390, same conditions | 1104 ms |
| LCP, reports at 390, same conditions | 484 ms |
| CLS, till at 390 | 0.048 |
| CLS, dashboard and reports | 0 |
| INP on typing in the till search | under 16 ms (no event over the 16 ms threshold) |

The reference scores for Square and Lightspeed are judgements about design, made from
what each vendor publishes about its own product and the screenshots on those pages.
They are not measurements of those products, and they are not a claim that either
product is worse than ours overall: each does things this system does not, and the
comparison exists only to keep our own bar honest.

## Sources

- Square for Retail, capabilities: https://squareup.com/us/en/retail/capabilities
  (offline payments stored until back online; items created by scanning GTINs with a
  barcode scanner or the phone camera).
- Lightspeed Retail (X-Series), selling in offline mode:
  https://x-series-support.lightspeedhq.com/hc/en-us/articles/25534272395163-Selling-in-offline-mode
  (offline mode as a backup, limited to the Sell and Status pages, requires a prior
  login and an initial sync, disabled by clearing the browser cache).
