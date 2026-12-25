/* Deprecated and intentionally disabled.
 * The previous implementation created synthetic 100-unit OPENING batches for every active
 * product in every non-test branch. That is not real inventory and corrupts stock/FEFO reports.
 * Use the sourced catalogue export/import workflow for inactive product references, then receive
 * actual supplier batches through the normal receiving screen.
 */
console.error("grow-catalogue is disabled: it must not create synthetic opening stock or branch prices.");
console.error("Use npm run catalog:winter:export, review the workbook, and receive real batches normally.");
process.exitCode = 1;
