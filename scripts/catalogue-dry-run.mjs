import fs from "node:fs";
import { createHash } from "node:crypto";

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const additions = read("../data/catalogue-additions-2026-12-25.json");
const snapshots = read("../data/catalogue-prices-2026-12-24.json");
const normalize = (value) => String(value ?? "").normalize("NFKC").toLowerCase()
  .replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
  .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim().replace(/\s+/g, " ");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const cancelled = (row) => /cancelled|withdrawn|ملغي|ملغى|مسحوب/i.test([row.name_ar, row.name_en].join(" "));
const candidates = new Map();
let cancelledRows = 0, invalidRows = 0, additionRows = 0, priceRows = 0;

for (const row of additions) {
  if (cancelled(row)) { cancelledRows++; continue; }
  if (!row.name_ar || !(Number(row.price) > 0)) { invalidRows++; continue; }
  additionRows++;
  const key = normalize(row.name_ar) + "|" + normalize(row.name_en || "");
  if (!key.replace(/[| ]/g, "")) continue;
  const id = hash(key);
  candidates.set(id, { history: [], observations: 1 });
}
for (const row of snapshots) {
  if (cancelled(row)) { cancelledRows++; continue; }
  if (!row.name_ar || !(Number(row.price) > 0)) { invalidRows++; continue; }
  priceRows++;
  const key = normalize(row.name_ar);
  if (!key) continue;
  const id = hash(key);
  const prior = candidates.get(id);
  if (prior) { prior.history.push(row); prior.observations++; }
  else candidates.set(id, { history: [row], observations: 1 });
}
console.log(JSON.stringify({
  mode: "dry-run",
  additionsSourceRows: additions.length,
  priceHistorySourceRows: snapshots.length,
  eligibleAdditionRows: additionRows,
  eligiblePriceRows: priceRows,
  cancelledRowsExcluded: cancelledRows,
  invalidRowsExcluded: invalidRows,
  candidateProductsAfterImporterDeduplication: candidates.size,
  historicalObservationsToImport: [...candidates.values()].reduce((sum, item) => sum + item.observations, 0),
  databaseWrites: 0,
  physicalStockCreated: 0,
  branchSellingPricesChanged: 0
}, null, 2));
