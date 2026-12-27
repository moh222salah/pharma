import { q, one } from "@/lib/db";
import { assertBranch } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";
import { audit, clientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** A big basket is many round trips against a serverless database; give the invocation room to
 *  finish rather than being cut off halfway through a sale. */
export const maxDuration = 60;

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

    const results: { op_id: string; status: string; code?: string; detail?: string; ref?: string }[] = [];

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
      const seen = await one<{ result: string; unfinished: boolean; stale: boolean }>(
        `select result,
                (result = 'pending' or (result = 'applied' and applied_at is null)) as unfinished,
                received_at < now() - interval '2 minutes' as stale
           from sync_ops where op_id = $1`, [op.op_id],
      );
      // A row that was never finished (the function died mid-way) would otherwise block the op
      // for good. Once it is old it is dropped and run again; every target is idempotent.
      if (seen?.unfinished && seen.stale) {
        await q(
          `delete from sync_ops where op_id = $1 and received_at < now() - interval '2 minutes'`,
          [op.op_id],
        );
      } else if (seen) {
        // What the first attempt did decides the answer. 'duplicate' is reserved for work that
        // is really on the books: a refused op comes back refused, with the same reason, so a
        // device that retries it can never mistake a refusal for a sync.
        const stored = String(seen.result ?? "");
        if (stored === "applied" && !seen.unfinished) {
          results.push({ op_id: op.op_id, status: "duplicate" });
        } else if (stored.startsWith("exception:")) {
          results.push({ op_id: op.op_id, status: "exception", code: stored.slice("exception:".length) });
        } else {
          results.push({ op_id: op.op_id, status: "retry", code: "in_flight" });
        }
        continue;
      }

      // Checked before the op is recorded, so a refusal can never leave a row behind.
      if (op.payload?.branch_id) {
        try {
          assertBranch(user, op.payload.branch_id);
        } catch {
          results.push({ op_id: op.op_id, status: "exception", code: "branch_forbidden" });
          continue;
        }
      }

      const taken = await one<{ op_id: string }>(
        `select op_id from sync_ops where device_id = $1 and seq = $2`,
        [deviceId, op.seq],
      );
      if (taken) {
        // The same op sent twice at once is not a clash: it is still being worked on.
        if (taken.op_id === op.op_id) {
          results.push({ op_id: op.op_id, status: "retry", code: "in_flight" });
          continue;
        }
        results.push({ op_id: op.op_id, status: "exception", code: "seq_taken" });
        continue;
      }

      try {
        await q(
          `insert into sync_ops (op_id, device_id, seq, type, payload, result) values ($1,$2,$3,$4,$5,'pending')`,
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
        } else if (res.status >= 500 || res.status === 401 || res.status === 429 || data.error === "sale_not_found_yet") {
          // Only what can change by itself is retried: a server fault, an expired session, or a
          // return that arrived before its sale. A business refusal (closed shift, price,
          // stock) would be refused forever, so it goes back to the device with its reason.
          await q(`delete from sync_ops where op_id = $1`, [op.op_id]);
          results.push({ op_id: op.op_id, status: "retry", code: data.error ?? "server_error", detail: data.detail });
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
