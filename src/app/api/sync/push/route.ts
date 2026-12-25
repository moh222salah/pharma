import { q, one } from "@/lib/db";
import { assertBranch } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";
import { audit, clientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

type Op = { op_id: string; seq: number; type: string; occurred_at?: string; payload: any };

const ENDPOINT: Record<string, string> = {
  sale: "/api/sales",
  return: "/api/returns",
  "cash.move": "/api/cash",
  "shift.open": "/api/shifts",
  "shift.close": "/api/shifts",
};

/**
 * One push from a device. Each op is guarded by (device_id, seq) so a repeated
 * send can never be applied twice, and the device only drops it from its outbox
 * after the status comes back applied, duplicate or exception.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const deviceId = str(body.device_id, 80);
    const ops: Op[] = Array.isArray(body.ops) ? body.ops : [];
    if (!deviceId) return fail(400, "missing_device");
    if (ops.length > 100) return fail(413, "batch_too_large");

    const cookie = req.headers.get("cookie") ?? "";
    const origin = new URL(req.url).origin;

    await q(
      `insert into devices (id, branch_id, label, last_seen) values ($1,$2,$3, now())
       on conflict (id) do update set last_seen = now()`,
      [deviceId, user.branch_id, user.name],
    );

    const results: { op_id: string; status: string; code?: string; ref?: string }[] = [];

    // Same rule on the server: sales first, then everything that depends on them.
    const ordered = [...ops].sort((a, b) => {
      const weight = (op: any) => (op.type === "return" ? 1 : 0);
      return weight(a) - weight(b) || a.seq - b.seq;
    });
    for (const op of ordered) {
      const type = str(op.type, 30) ?? "";
      const endpoint = ENDPOINT[type];
      if (endpoint && op.payload?.branch_id) assertBranch(user, op.payload.branch_id);

      // The op id is the identity of the work. Seeing it again means the device is
      // resending after a lost ack, so it comes back as a duplicate and nothing runs twice.
      const seen = await one<{ op_id: string; result: string }>(
        `select op_id, result from sync_ops where op_id = $1`,
        [op.op_id],
      );
      if (seen) {
        if (seen.result === "applied") {
          results.push({ op_id: op.op_id, status: "duplicate" });
        } else if (seen.result.startsWith("exception:") || seen.result === "exception") {
          results.push({ op_id: op.op_id, status: "exception", code: seen.result.replace(/^exception:?/, "") || "rejected" });
        } else {
          // Another request has accepted this operation but has not committed its business action yet.
          // Never acknowledge it as a duplicate until the first request marks it applied.
          results.push({ op_id: op.op_id, status: "retry", code: "operation_in_progress" });
        }
        continue;
      }

      const taken = await one<{ op_id: string }>(
        `select op_id from sync_ops where device_id = $1 and seq = $2`,
        [deviceId, op.seq],
      );
      if (taken) {
        results.push({ op_id: op.op_id, status: "exception", code: "seq_taken" });
        continue;
      }

      try {
        await q(
          `insert into sync_ops (op_id, device_id, seq, type, result, payload) values ($1,$2,$3,$4,'processing',$5)`,
          [op.op_id, deviceId, op.seq, type, JSON.stringify(op.payload ?? {})],
        );
      } catch (err: any) {
        const message = String(err?.message ?? "");
        if (message.includes("sync_ops_device_id_seq_key")) {
          results.push({ op_id: op.op_id, status: "exception", code: "seq_taken" });
        } else if (message.includes("sync_ops_pkey")) {
          // A concurrent sender may hit the unique key before the first request commits.
          // Inspect the durable result instead of treating every key conflict as success.
          const existing = await one<{ result: string }>(
            `select result from sync_ops where op_id = $1`,
            [op.op_id],
          );
          if (existing?.result === "applied") {
            results.push({ op_id: op.op_id, status: "duplicate" });
          } else if (existing?.result?.startsWith("exception:")) {
            results.push({ op_id: op.op_id, status: "exception", code: existing.result.slice(10) });
          } else {
            results.push({ op_id: op.op_id, status: "retry", code: "operation_in_progress" });
          }
        } else {
          throw err;
        }
        continue;
      }

      if (!endpoint) {
        await q(`update sync_ops set result = 'exception' where op_id = $1`, [op.op_id]);
        results.push({ op_id: op.op_id, status: "exception", code: "unknown_type" });
        continue;
      }

      try {
        const res = await fetch(origin + endpoint, {
          method: "POST",
          headers: { "content-type": "application/json", cookie },
          body: JSON.stringify(op.payload ?? {}),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          await q(`update sync_ops set result = 'applied', applied_at = now() where op_id = $1`, [op.op_id]);
          results.push({ op_id: op.op_id, status: "applied", ref: data.sale_id ?? data.return_id ?? data.id });
        } else if (res.status >= 500 || res.status === 409 || data.error === "sale_not_found_yet") {
          // The work is still valid, it just arrived before the document it refers to. The op
          // row is dropped so the next flush sends it again instead of parking it as failed.
          await q(`delete from sync_ops where op_id = $1`, [op.op_id]);
          results.push({ op_id: op.op_id, status: "retry", code: data.error ?? "server_error" });
        } else {
          // The reason is kept on the op row, not only in this response: the device may never
          // ask again, and 'exception' alone cannot be told apart from a bug months later.
          const reason = String(data.error ?? `http_${res.status}`).slice(0, 120);
          await q(`update sync_ops set result = $2 where op_id = $1`, [op.op_id, `exception:${reason}`]);
          results.push({ op_id: op.op_id, status: "exception", code: reason });
        }
      } catch {
        await q(`delete from sync_ops where op_id = $1`, [op.op_id]);
        results.push({ op_id: op.op_id, status: "retry", code: "network" });
      }
    }

    const maxSeq = ops.reduce((m, o) => Math.max(m, Number(o.seq) || 0), 0);
    if (maxSeq) await q(`update devices set last_seq = greatest(last_seq, $2) where id = $1`, [deviceId, maxSeq]);
    await audit({
      user, action: "sync.push", entity: "device", entityId: deviceId,
      summary: `${results.filter((r) => r.status === "applied").length}/${ops.length} applied`, ip: clientIp(req),
    });
    return ok({ results, server_time: new Date().toISOString() });
  } catch (err) {
    return handleError(err);
  }
}
