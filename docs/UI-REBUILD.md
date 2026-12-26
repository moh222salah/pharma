# The interface rebuild

His order: the system's interface on phone and laptop with a hero that belongs to a premium product,
charts and analytics that read at a glance, stat cards, the latest operations and invoices, and clear
sections. He pointed at ndserp (NDS ERP's sales dashboard) as the level of finish he wants, with six
screenshots: five of our own screens and one of theirs.

## What the reference actually does

Reading the ndserp screenshot, its strength is composition, not decoration:

1. **A dashboard band, not a page title.** Company, dashboard name and the period on one line, then a
   row of status chips that are each a live count with a tone (overdue invoices, open orders,
   unallocated advances), then "updated at · refresh" as the last line of the band. The band is dark
   and the page below it is light, so the eye knows where the summary ends.
2. **Stat cards with four layers each**: a small label, the figure with its unit, a delta against the
   previous period with an arrow, and a sparkline of the same series along the bottom edge. A tinted
   icon chip sits top-right and carries the card's subject. That is why the cards feel dense and
   calm at once: the number is the only loud thing in them.
3. **Charts that state their own frame**: title, a subtitle naming the measure and the currency, the
   value printed under each bar, and a legend that carries both the count and the share. No chart
   without its own caption.
4. **A ranked list that is a ranking, not a table**: rank badge, name, amount, and a bar whose length
   is the amount. Five rows, no pagination.
5. **A latest-activity block with a tinted header strip** and a table whose first column is the
   document number in a monospace pill, with status pills at the end.

## What we take, and what we do not

We take the density, the four-layer stat card, the band, the captioned chart, the ranked list and the
tinted activity header. We do not take their layout, their type sizes, their green/amber/red icon
chips, their LTR table or their copy. Our identity stays: blue base, the three tones that mean selling
and money (blue), stock (teal) and people and administration (violet), the drawn accent rule already
in place, and Arabic first with a real line height.

## The slices, in this order

1. **The hero and the shell.** A dashboard band that carries: the branch and the period, the day's
   takings as the one big figure, three status chips that are live counts (invoices today, returns
   today, open shifts), the comparison line, the seven-day sparkline, and "آخر تحديث · تحديث" at its
   foot. The shell around it gets the same rhythm: one header, one dock, the same gutters at 390 and
   1440.
2. **Charts and analytics.** Every chart gets a caption with its measure and its currency, values
   under the bars, and a legend that carries the share. The donuts become two-column rows with the
   share printed, not a ring with a mystery.
3. **Stat cards and the latest operations.** The four-layer card (label, figure, delta vs the same
   window yesterday, sparkline, subject chip). The latest invoices get the tinted header strip, the
   document number in a pill, and a status pill at the end.

Each slice ships on its own: built, shot at 390 and 1440 in both themes, checked against the
acceptance numbers (no horizontal scroll at 360/390/768/1440, 44px targets, no console errors, no dead
buttons, every figure from the database), the refusal script re-run, then committed, deployed and
reported with frames.

## Rules that do not move

- Every figure comes from the database or is visibly labelled empty. No invented number, no fake
  sparkline, no placeholder chart.
- A cashier's home stays his own figures with no stock cards; a manager stays inside his branch; the
  impersonation bar stays above whatever we build.
- Arabic line height and numeric isolation exactly as the rest of the app: `\u2066…\u2067` around
  money and ranges, a non-breaking space before ج.م.
- Motion serves the hierarchy and stops for `prefers-reduced-motion`.
