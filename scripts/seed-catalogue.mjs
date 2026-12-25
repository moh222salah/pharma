/* Deprecated and intentionally disabled.
 * The former implementation wrote estimated prices and fabricated 60-unit batches to every
 * non-test branch with a generated expiry date and synthetic supplier/cost. This is not real
 * inventory and must never be used in a live pharmacy database.
 *
 * Use the master reference catalogue export/import workflow. Products remain inactive until
 * verified; branch prices and stock must come from approved price lists and actual receiving.
 */
console.error("seed-catalogue is disabled: it generated synthetic stock, costs, suppliers and expiry dates.");
console.error("Use npm run catalog:master:export and receive real supplier batches normally.");
process.exitCode = 1;
