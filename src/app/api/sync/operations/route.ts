import { createHash } from "node:crypto";
import { one, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

const allowedTypes = new Set([
  "shift.open",
  "shift.close",
  "cash.move",
  "return",
  "count",
  "receive",
]);

type StoredOperation = {
  op_id: string;
  device_id: string;
  device_seq: string;
  branch_id: string;
  payload_hash: string;
  status: string;
  result: unknown;
};

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "shifts.own");
    const body = await readJson(req);
    const opId = str(body.op_id, 64);
    const deviceId = str(body.device_id, 120);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const operationType = str(body.type, 40);
    const occurredAt = str(body.occurred_at, 40);
    const schemaVersion = Number(body.schema_version);
    const sequence = Number(body.seq);

    if (!opId || !deviceId || !branchId || !operationType || !occurredAt) {
      return fail(400, "missing_operation_fields");
    }
    if (!/^[0-9a-f-]{36}$/i.test(opId)) return fail(400, "invalid_op_id");
    if (!allowedTypes.has(operationType)) return fail(400, "unsupported_operation_type");
    if (!Number.isSafeInteger(sequence) || sequence < 1) return fail(400, "invalid_device_sequence");
    if (!Number.isSafeInteger(schemaVersion) || schemaVersion !== 1) return fail(400, "unsupported_schema_version");
    if (!body.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) {
      return fail(400, "invalid_operation_payload");
    }
    if (!Number.isFinite(Date.parse(occurredAt))) return fail(400, "invalid_occurred_at");

    assertBranch(user, branchId);
    const canonicalPayload = JSON.stringify(body.payload);
    const payloadHash = createHash("sha256").update(canonicalPayload).digest("hex");

    const result = await tx(async (client) => {
      const inserted = await client.query<StoredOperation>(
        `insert into sync_operations
          (op_id, device_id, device_seq, branch_id, user_id, operation_type,
           occurred_at, schema_version, payload, payload_hash)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10)
         on conflict do nothing
         returning op_id, device_id, device_seq::text, branch_id, payload_hash, status, result`,
        [opId, deviceId, sequence, branchId, user.id, operationType,
          occurredAt, schemaVersion, canonicalPayload, payloadHash],
      );

      let row = inserted.rows[0];
      let duplicate = false;
      if (!row) {
        const existing = await client.query<StoredOperation>(
          `select op_id, device_id, device_seq::text, branch_id, payload_hash, status, result
             from sync_operations
            where op_id = $1 or (device_id = $2 and device_seq = $3)
            for update`,
          [opId, deviceId, sequence],
        );
        row = existing.rows[0];
        if (!row || row.op_id !== opId || row.device_id !== deviceId ||
            Number(row.device_seq) !== sequence || row.branch_id !== branchId ||
            row.payload_hash !== payloadHash) throw new Error("sync_operation_conflict");
        duplicate = true;
        if (row.status === "applied") return { duplicate, operation: row };
      }

      let businessResult: Record<string, unknown> | null = null;
      if (operationType === "shift.open") {
        const openingCashRaw = body.payload.opening_cash === undefined ? 0 : Number(body.payload.opening_cash);
        if (!Number.isFinite(openingCashRaw) || openingCashRaw < 0) throw new Error("invalid_shift_open_payload");
        const openingCash = round2(openingCashRaw);
        const openedAt = str(body.payload.opened_at, 40) ?? occurredAt;
        const shiftId = str(body.payload.shift_id, 64);
        if (!shiftId || !Number.isFinite(Date.parse(openedAt))) throw new Error("invalid_shift_open_payload");
        const existingShift = await client.query(
          `select id, branch_id, user_id, status from shifts where id = $1 for update`, [shiftId],
        );
        if (existingShift.rows[0]) {
          const s = existingShift.rows[0];
          if (s.branch_id !== branchId || s.user_id !== user.id) throw new Error("shift_identity_conflict");
          businessResult = { shift_id: shiftId, already_open: s.status === "open" };
        } else {
          const active = await client.query(
            `select id from shifts where user_id = $1 and status = 'open' for update`, [user.id],
          );
          if (active.rows[0]) throw new Error("another_shift_is_open");
          await client.query(
            `insert into shifts (id, branch_id, user_id, opening_cash, opened_at)
             values ($1,$2,$3,$4,$5)`,
            [shiftId, branchId, user.id, openingCash, openedAt],
          );
          businessResult = { shift_id: shiftId, opened: true };
        }
      } else if (operationType === "shift.close") {
        const shiftId = str(body.payload.shift_id, 64);
        const countedCashRaw = Number(body.payload.counted_cash);
        if (!shiftId || !Number.isFinite(countedCashRaw) || countedCashRaw < 0) throw new Error("invalid_shift_close_payload");
        const countedCash = round2(countedCashRaw);
        const shift = await client.query(
          `select id, branch_id, user_id, opening_cash::text, opened_at, status
             from shifts where id = $1 for update`, [shiftId],
        );
        const s = shift.rows[0];
        if (!s || s.user_id !== user.id || s.branch_id !== branchId) throw new Error("shift_not_owned");
        if (s.status === "closed") {
          const closed = await client.query(
            `select expected_cash::text, counted_cash::text, variance::text from shifts where id = $1`, [shiftId],
          );
          businessResult = { shift_id: shiftId, already_closed: true, expected: Number(closed.rows[0].expected_cash), counted: Number(closed.rows[0].counted_cash), variance: Number(closed.rows[0].variance) };
        } else {
          const totals = await client.query<{ cash_sales: string; cash_refunds: string }>(
            `select
               coalesce((select sum(sp.amount) from sale_payments sp join sales sale on sale.id = sp.sale_id
                          where sale.shift_id = $1 and sp.method = 'cash' and sale.status <> 'void'), 0)::text as cash_sales,
               coalesce((select sum(r.total) from returns r
                          where r.branch_id = $2 and r.user_id = $3 and r.created_at >= $4), 0)::text as cash_refunds`,
            [shiftId, branchId, user.id, s.opened_at],
          );
          const expected = round2(Number(s.opening_cash) + Number(totals.rows[0]?.cash_sales ?? 0) - Number(totals.rows[0]?.cash_refunds ?? 0));
          const variance = round2(countedCash - expected);
          await client.query(
            `update shifts set status='closed', closed_at=now(), counted_cash=$2,
                    expected_cash=$3, variance=$4, notes=$5 where id=$1`,
            [shiftId, countedCash, expected, variance, str(body.payload.notes, 400)],
          );
          businessResult = { shift_id: shiftId, expected, counted: countedCash, variance };
        }
      }

      if (businessResult) {
        const updated = await client.query<StoredOperation>(
          `update sync_operations set status='applied', processed_at=now(), result=$2::jsonb
            where op_id=$1 returning op_id, device_id, device_seq::text, branch_id, payload_hash, status, result`,
          [opId, JSON.stringify(businessResult)],
        );
        row = updated.rows[0];
      }
      return { duplicate, operation: row };
    });

    return ok({
      ok: true,
      duplicate: result.duplicate,
      accepted: true,
      status: result.operation.status,
      op_id: result.operation.op_id,
      seq: Number(result.operation.device_seq),
      result: result.operation.result,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "sync_operation_conflict") return fail(409, "sync_operation_conflict");
    if (err instanceof Error && ["invalid_shift_open_payload","invalid_shift_close_payload","shift_identity_conflict","another_shift_is_open","shift_not_owned"].includes(err.message)) {
      return fail(409, err.message);
    }
    return handleError(err);
  }
}
