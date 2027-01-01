import { one, q } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireEditor();
    assertCan(user, "print.manage");
    const { id } = await ctx.params;
    const body = await readJson(req);
    const action = str(body.action, 20);
    const job = await one<any>(`select id, branch_id, kind, status from print_jobs where id = $1`, [id]);
    if (!job) return fail(404, "not_found");
    assertBranch(user, job.branch_id);
    if (job.status !== "queued") return ok({ ok: true, already: true });

    if (action === "ack") {
      await q(
        `update print_jobs set status = 'printed', printed_by = $2, printed_at = now(), attempts = attempts + 1 where id = $1`,
        [id, user.id],
      );
      await audit({ user, action: "print.ack", entity: "print_job", entityId: id, summary: job.kind, ip: clientIp(req) });
      return ok({ ok: true });
    }
    if (action === "fail") {
      await q(
        `update print_jobs set status = 'failed', attempts = attempts + 1, error = $2 where id = $1`,
        [id, str(body.error, 300)],
      );
      await audit({ user, action: "print.fail", entity: "print_job", entityId: id, summary: str(body.error, 200) ?? undefined, ip: clientIp(req) });
      return ok({ ok: true });
    }
    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
