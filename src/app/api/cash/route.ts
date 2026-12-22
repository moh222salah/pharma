import { randomUUID } from "node:crypto";
import { one, q } from "@/lib/db";
import { assertBranch } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Cash leaving or entering the drawer inside a shift: an expense or a deposit. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const clientId = str(body.client_id, 120);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const kind = str(body.kind, 20);
    const amount = num(body.amount);
    if (!clientId || !branchId || !kind || amount <= 0) return fail(400, "missing_fields");
    if (!["expense", "deposit"].includes(kind)) return fail(400, "bad_kind");
    assertBranch(user, branchId);

    const existing = await one<{ id: string }>(`select id from cash_movements where client_id = $1`, [clientId]);
    if (existing) return ok({ ok: true, duplicate: true, id: existing.id });

    const id = randomUUID();
    await q(
      `insert into cash_movements (id, client_id, branch_id, shift_id, kind, amount, reason, created_by, device_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, clientId, branchId, str(body.shift_id, 64), kind, amount, str(body.reason, 200), user.id, str(body.device_id, 64)],
    );
    await audit({ user, action: `cash.${kind}`, entity: "cash_movement", entityId: id, summary: `${amount} EGP`, ip: clientIp(req) });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}
