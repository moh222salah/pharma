import { readFileSync } from "node:fs";
const base = process.env.BASE ?? "http://localhost:3100";
const token = readFileSync("/tmp/his-token", "utf8").trim();
const BRANCH = process.env.BRANCH ?? "dd7bab47-779d-4575-9c58-cf0ddd4d1946"; // فرع الجيزة
const N = Number(process.env.N ?? 25);

const take = () =>
  fetch(`${base}/api/sales/next-no`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: `pharma_session=${token}` },
    body: JSON.stringify({ branch_id: BRANCH }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

// All at once: every request in flight before any of them is answered.
const results = await Promise.all(Array.from({ length: N }, take));
const ok = results.filter((r) => r.status === 200 && r.body.receipt_no);
const numbers = ok.map((r) => r.body.receipt_no);
const seqs = ok.map((r) => Number(r.body.seq)).sort((a, b) => a - b);
const unique = new Set(numbers).size === numbers.length;
const contiguous = seqs.every((v, i) => i === 0 || v === seqs[i - 1] + 1);
const shape = numbers.every((n) => /^[A-Z0-9]{2,6}-[A-Z0-9]{1,8}-\d{8}-\d{3,6}$/.test(n));
const samePrefix = new Set(numbers.map((n) => n.split("-").slice(0, 3).join("-"))).size === 1;

// Give every number back, newest first, so the day's sequence is left exactly as it was found.
const held = ok.map((r) => ({ seq: Number(r.body.seq), day: String(r.body.day) })).sort((a, b) => b.seq - a.seq);
const released = [];
for (const h of held) {
  const r = await fetch(`${base}/api/sales/next-no`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: `pharma_session=${token}` },
    body: JSON.stringify({ branch_id: BRANCH, release: h }),
  }).then((x) => x.json().catch(() => ({})));
  released.push(r.released === true);
}

console.log(JSON.stringify({
  requested: N,
  succeeded: ok.length,
  failures: results.filter((r) => r.status !== 200).map((r) => ({ status: r.status, body: r.body })),
  sample: numbers.slice(0, 4),
  unique, contiguous, shape, samePrefix,
  seqRange: [seqs[0], seqs[seqs.length - 1]],
  allReleased: released.every(Boolean),
  releasedCount: released.filter(Boolean).length,
}, null, 1));
