import { createHash } from "node:crypto";
import { one, tx } from "@/lib/db";
import { assertBranch } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";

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
};

export async function POST(req: Request) {
  try {
    const user = await requireUser();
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
    if (!Number.isSafeInteger(schemaVersion) || schemaVersion < 1) return fail(400, "invalid_schema_version");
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
         returning op_id, device_id, device_seq::text, branch_id, payload_hash, status`,
        [opId, deviceId, sequence, branchId, user.id, operationType,
          occurredAt, schemaVersion, canonicalPayload, payloadHash],
      );

      if (inserted.rows[0]) return { duplicate: false, operation: inserted.rows[0] };

      const existing = await client.query<StoredOperation>(
        `select op_id, device_id, device_seq::text, branch_id, payload_hash, status
           from sync_operations
          where op_id = $1 or (device_id = $2 and device_seq = $3)
          for update`,
        [opId, deviceId, sequence],
      );
      const row = existing.rows[0];
      if (!row) throw new Error("sync_operation_conflict");
      if (row.op_id !== opId || row.device_id !== deviceId ||
          Number(row.device_seq) !== sequence || row.branch_id !== branchId ||
          row.payload_hash !== payloadHash) {
        throw new Error("sync_operation_conflict");
      }
      return { duplicate: true, operation: row };
    });

    return ok({
      ok: true,
      duplicate: result.duplicate,
      accepted: true,
      status: result.operation.status,
      op_id: result.operation.op_id,
      seq: Number(result.operation.device_seq),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "sync_operation_conflict") {
      return fail(409, "sync_operation_conflict");
    }
    return handleError(err);
  }
}
