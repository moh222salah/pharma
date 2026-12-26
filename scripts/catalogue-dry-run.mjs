import fs from "node:fs";
import { createHash } from "node:crypto";

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const additions = read("../data/catalogue-additions-2026-12-25.json");
const snapshots = read("../data/catalogue-prices-2026-12-24.json");
const normalize = (value) => String(value ?? "").normalize("NFKC").toLowerCase()
  .replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
  .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim().replace(/\s+/g, " ");
const productKey = (value) => { const normalized = normalize(value); const arabic = normalized.replace(/[a-z]+/g, " ").replace(/\s+/g, " ").trim(); return arabic || normalized; };\nconst hash = (value) => createHash("sha256").update(value).digest("hex");
const cancelled = (row) => /cancelled|withdrawn|ملغي|ملغى|مسحوب/i.test([row.name_ar, row.name_en].join(" "));
const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const candidates = new Map();
let cancelledRows = 0, invalidRows = 0, eligibleAdditionRows = 0, eligiblePriceRows = 0;

for (const row of additions) {
  if (cancelled(row)) { cancelledRows++; continue; }
  if (!row.name_ar || !(Number(row.price) > 0)) { invalidRows++; continue; }
  const key = productKey(row.name_ar);
  if (!key) { invalidRows++; continue; }
  eligibleAdditionRows++;
  const id = hash(key);
  candidates.set(id, { date: "2026-12-25", observations: 1, history: [] });
}

for (const row of snapshots) {
  if (cancelled(row)) { cancelledRows++; continue; }
  if (!row.name_ar || !(Number(row.price) > 0) || !validDate(row.date)) { invalidRows++; continue; }
  const key = productKey(row.name_ar);
  if (!key) { invalidRows++; continue; }
  eligiblePriceRows++;
  const id = hash(key);
  const prior = candidates.get(id);
  if (!prior) candidates.set(id, { date: String(row.date), observations: 1, history: [] });
  else {
    prior.history.push(row);
    prior.observations++;
    if (String(row.date) > prior.date) prior.date = String(row.date);
  }
}

const values = [...candidates.values()];
console.log(JSON.stringify({
  mode: "dry-run",
  additionsSourceRows: additions.length,
  priceHistorySourceRows: snapshots.length,
  eligibleAdditionRows,
  eligiblePriceRows,
  cancelledRowsExcluded: cancelledRows,
  invalidRowsExcluded: invalidRows,
  candidateProductsAfterImporterDeduplication: candidates.size,
  historicalObservationsToImport: values.reduce((sum, item) => sum + item.observations, 0),
  candidatesWithPriceLogMatches: values.filter((item) => item.history.length > 0).length,
  latestObservationDate: values.reduce((latest, item) => item.date > latest ? item.date : latest, ""),
  databaseWrites: 0,
  physicalStockCreated: 0,
  branchSellingPricesChanged: 0
}, null, 2));
