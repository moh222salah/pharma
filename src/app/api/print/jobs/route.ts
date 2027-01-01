import { randomUUID } from "node:crypto";
import { one, q } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024;

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "print.manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (id) {
      const job = await one<any>(
        `select id, branch_id, kind, ref_type, ref_id, payload, width_dots, status, attempts, reason, created_at, printed_at
           from print_jobs where id = $1`,
        [id],
      );
      if (!job) return fail(404, "not_found");
      assertBranch(user, job.branch_id);
      return ok({ job });
    }
    const branchId = url.searchParams.get("branch_id") || (user.role === "owner" ? null : user.branch_id);
    const status = url.searchParams.get("status");
    const jobs = await q(
      `select j.id, j.branch_id, j.kind, j.ref_type, j.ref_id, j.status, j.attempts, j.reason, j.created_at, j.printed_at,
              length(j.payload) as payload_len, b.name_ar as branch_ar, u.name as created_by_name
         from print_jobs j join branches b on b.id = j.branch_id left join users u on u.id = j.created_by
        where ($1::uuid is null or j.branch_id = $1::uuid) and ($2::text is null or j.status = $2::text)
        order by j.created_at desc limit 100`,
      [branchId, status],
    );
    return ok({ jobs });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "print.manage");
    const body = await readJson(req);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const kind = str(body.kind, 20);
    const payload = typeof body.payload === "string" ? body.payload : "";
    if (!branchId || !kind || !payload) return fail(400, "missing_fields");
    if (!["receipt", "reprint", "shift_close", "label"].includes(kind)) return fail(400, "bad_kind");
    if (payload.length > MAX_BYTES) return fail(413, "payload_too_large");
    assertBranch(user, branchId);
    if (kind === "reprint" && !str(body.reason, 200)) return fail(400, "reason_required");

    const id = randomUUID();
    await q(
      `insert into print_jobs (id, branch_id, terminal_id, kind, ref_type, ref_id, payload, width_dots, reason, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [id, branchId, str(body.terminal_id, 60), kind, str(body.ref_type, 30), str(body.ref_id, 64),
       payload, Math.round(num(body.width_dots, 576)), str(body.reason, 200), user.id],
    );
    await audit({
      user, action: kind === "reprint" ? "print.reprint" : "print.enqueue",
      entity: "print_job", entityId: id,
      summary: `${kind} ${str(body.ref_type, 30) ?? ""} ${str(body.ref_id, 64) ?? ""}${body.reason ? ` — ${body.reason}` : ""}`,
      ip: clientIp(req),
    });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}
