import { one, q } from "./db";

/* One number for a sale, made by the database.

   PH-B1-26122026-001 is four facts: the pharmacy's short code from settings, the branch's short
   code, the Cairo day, and that branch's count for that day. The count is a row per branch per day
   and it is moved with a single atomic upsert, so two tills committing in the same second take two
   different numbers and neither can read a stale value. Nothing here depends on a browser, so the
   number cannot drift between the screen, the list and the paper. */

const PHARMACY_KEY = "invoice";

export async function pharmacyCode(): Promise<string> {
  const row = await one<{ value: { pharmacy_code?: string } }>(
    `select value from settings where key = $1`,
    [PHARMACY_KEY],
  );
  const raw = String(row?.value?.pharmacy_code ?? "PH").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return raw.slice(0, 6) || "PH";
}

/** DDMMYYYY out of a yyyy-mm-dd day, which is how the number reads. */
export function dayStamp(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}${m}${y}`;
}

export function formatInvoiceNo(pharmacy: string, branch: string, day: string, seq: number): string {
  return `${pharmacy}-${branch}-${dayStamp(day)}-${String(seq).padStart(3, "0")}`;
}

export const INVOICE_NO_RE = /^[A-Z0-9]{2,6}-[A-Z0-9]{1,8}-\d{8}-\d{3,6}$/;

/** The branch's short code, falling back to its code, so every branch answers with something. */
export async function branchShortCode(c: any, branchId: string): Promise<string> {
  const { rows } = await c.query(
    `select coalesce(nullif(short_code, ''), code) as code from branches where id = $1`,
    [branchId],
  );
  return String(rows[0]?.code ?? "B1").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "B1";
}

/** The two short codes change about once in the life of a shop, so they are held for a minute
    instead of being read on every sale. */
let codeCache: { at: number; pharmacy: string; branches: Record<string, string> } | null = null;

async function codes(branchId: string): Promise<{ pharmacy: string; branch: string }> {
  if (!codeCache || Date.now() - codeCache.at > 60_000 || !codeCache.branches[branchId]) {
    const [setting] = await q<{ value: { pharmacy_code?: string } }>(`select value from settings where key = $1`, [PHARMACY_KEY]);
    const rows = await q<{ id: string; code: string | null }>(
      `select id, coalesce(nullif(short_code, ''), code) as code from branches`,
    );
    const pharmacy = String(setting?.value?.pharmacy_code ?? "PH").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "PH";
    codeCache = {
      at: Date.now(),
      pharmacy,
      branches: Object.fromEntries(rows.map((r) => [r.id, String(r.code ?? "B1").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "B1"])),
    };
  }
  return { pharmacy: codeCache.pharmacy, branch: codeCache.branches[branchId] ?? "B1" };
}

/** Take the next number for this branch today.

    One statement against the pool, no transaction held open: the upsert is atomic by itself, so
    two tills in the same second take two different numbers without either waiting on the other and
    without holding a connection while a whole sale is written. */
export async function takeInvoiceNo(c: any, branchId: string): Promise<{ seq: number; day: string; no: string }> {
  const run = c ?? null;
  const sql = `insert into invoice_sequences (branch_id, day, last_no)
     values ($1, (now() at time zone 'Africa/Cairo')::date, 1)
     on conflict (branch_id, day) do update set last_no = invoice_sequences.last_no + 1
     returning last_no, to_char(day, 'YYYY-MM-DD') as day`;
  const rows = run ? (await run.query(sql, [branchId])).rows : await q<any>(sql, [branchId]);
  const seq = Number(rows[0].last_no);
  const day = String(rows[0].day);
  const { pharmacy, branch } = await codes(branchId);
  return { seq, day, no: formatInvoiceNo(pharmacy, branch, day, seq) };
}

/** Give a number back when the payment sheet is closed without a sale, so the day has no holes.
    Only the number that is still on top can be returned; anything else is left alone. */
export async function releaseInvoiceNo(c: any, branchId: string, day: string, seq: number): Promise<boolean> {
  const sql = `update invoice_sequences set last_no = last_no - 1
      where branch_id = $1 and day = $2::date and last_no = $3 and last_no > 0
      returning last_no`;
  const rows = c ? (await c.query(sql, [branchId, day, seq])).rows : await q<any>(sql, [branchId, day, seq]);
  return rows.length > 0;
}
