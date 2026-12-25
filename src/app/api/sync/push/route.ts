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

      // The op id is the identity of the work. Seeing it again means the device is
      // resending after a lost ack, so it comes back as a duplicate and nothing runs twice.
      const seen = await one<{ op_id: string; result: string | null }>(
        `select op_id, result from sync_ops where op_id = $1`, [op.op_id],
      );
      if (seen) {
        // What the first attempt did decides the answer. 'duplicate' is reserved for work that
        // is really on the books: a refused op comes back refused, with the same reason, so a
        // device that retries it can never mistake a refusal for a sync.
        const stored = String(seen.result ?? "");
        if (stored === "applied") {
          results.push({ op_id: op.op_id, status: "duplicate" });
        } else if (stored.startsWith("exception:")) {
          results.push({ op_id: op.op_id, status: "exception", code: stored.slice("exception:".length) });
        } else {
          // A process may have died after the domain request reached the server. Never replay
          // an indeterminate financial operation automatically; park it for explicit review.
          const stale = await one<{ op_id: string }>(
            `update sync_ops set result = 'exception:manual_review'
               where op_id = $1 and result = 'processing'
                 and received_at < now() - interval '2 minutes'
             returning op_id`,
            [op.op_id],
          );
          if (stale) results.push({ op_id: op.op_id, status: "exception", code: "manual_review" });
          else results.push({ op_id: op.op_id, status: "retry", code: "in_flight" });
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

      if (op.payload?.branch_id) {
        try {
          assertBranch(user, op.payload.branch_id);
        } catch {
          results.push({ op_id: op.op_id, status: "exception", code: "branch_forbidden" });
          continue;
        }
      }

      try {
        await q(
          `insert into sync_ops (op_id, device_id, seq, type, payload, result) values ($1,$2,$3,$4,$5,'processing')`,
          [op.op_id, deviceId, op.seq, type, JSON.stringify(op.payload ?? {})],
        );
      } catch (err: any) {
        const message = String(err?.message ?? "");
        if (message.includes("sync_ops_device_id_seq_key")) {
          results.push({ op_id: op.op_id, status: "exception", code: "seq_taken" });
        } else if (message.includes("sync_ops_pkey")) {
          // Another request inserted the same op at the same moment; its outcome is not ours to
          // guess, so the device asks again rather than being told it landed.
          results.push({ op_id: op.op_id, status: "retry", code: "in_flight" });
        } else {
          throw err;
        }
        continue;
      }

      if (!endpoint) {
        await q(`update sync_ops set result = 'exception:unknown_type' where op_id = $1`, [op.op_id]);
        results.push({ op_id: op.op_id, status: "exception", code: "unknown_type" });
        continue;
      }

      let res: Response;
      let data: any = {};
      try {
        res = await fetch(origin + endpoint, {
          method: "POST",
          headers: { "content-type": "application/json", cookie },
          body: JSON.stringify(op.payload ?? {}),
        });
        data = await res.json().catch(() => ({}));
      } catch {
        // The request may have committed before its response was lost. Keep the inbox row and
        // park it for review; deleting it here could replay a cash or stock mutation twice.
        await q(`update sync_ops set result = 'exception:manual_review' where op_id = $1 and result = 'processing'`, [op.op_id]);
        results.push({ op_id: op.op_id, status: "exception", code: "manual_review" });
        continue;
      }

      if (res.ok) {
        try {
          await q(`update sync_ops set result = 'applied', applied_at = now() where op_id = $1`, [op.op_id]);
          results.push({ op_id: op.op_id, status: "applied", ref: data.sale_id ?? data.return_id ?? data.id });
        } catch {
          // The domain endpoint may already have committed. Leave the inbox row processing so
          // the stale-operation guard parks it instead of allowing a second domain mutation.
          results.push({ op_id: op.op_id, status: "retry", code: "ack_pending" });
        }
      } else if (data.error === "sale_not_found_yet") {
        await q(`delete from sync_ops where op_id = $1 and result = 'processing'`, [op.op_id]);
        results.push({ op_id: op.op_id, status: "retry", code: data.error });
      } else if (res.status >= 500) {
        await q(`update sync_ops set result = 'exception:manual_review' where op_id = $1 and result = 'processing'`, [op.op_id]);
        results.push({ op_id: op.op_id, status: "exception", code: "manual_review" });
      } else {
        const reason = String(data.error ?? (res.status === 409 ? "conflict" : `http_${res.status}`)).slice(0, 120);
        await q(`update sync_ops set result = $2 where op_id = $1`, [op.op_id, `exception:${reason}`]);
        results.push({ op_id: op.op_id, status: "exception", code: reason });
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
