import { q, one } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { audit, clientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Open sync conflicts for the user's branch scope, newest first. */
export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const scope = user.role === "owner" ? null : user.branch_id;
    const open = await q<any>(
      `select c.id, c.client_id, c.kind, c.detail, c.created_at,
              p.name_ar as product_ar, p.name_en as product_en,
              b.name_ar as branch_ar
         from sync_conflicts c
         left join products p on p.id::text = c.detail->>'product_id'
         left join branches b on b.id = c.branch_id
        where c.resolved_at is null and ($1::uuid is null or c.branch_id = $1::uuid)
        order by c.created_at desc limit 100`,
      [scope],
    );
    const resolved = await one<{ n: number }>(
      `select count(*)::int as n from sync_conflicts c
        where c.resolved_at is not null and ($1::uuid is null or c.branch_id = $1::uuid)`,
      [scope],
    );
    return ok({ open, resolved: resolved?.n ?? 0 });
  } catch (err) {
    return handleError(err);
  }
}

/** Close a conflict with the decision that settled it. */
export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "products.read");
    const body = await readJson(req);
    const id = str(body.id, 64);
    if (!id) return fail(400, "missing_id");
    const row = await one<{ id: string; branch_id: string | null }>(
      `select id, branch_id from sync_conflicts where id = $1 and resolved_at is null`,
      [id],
    );
    if (!row) return fail(404, "not_found");
    if (user.role !== "owner" && row.branch_id && row.branch_id !== user.branch_id) {
      return fail(403, "branch_forbidden");
    }
    const note = str(body.note, 300);
    await q(
      `update sync_conflicts set resolved_at = now(), resolved_by = $2, resolution_note = $3 where id = $1`,
      [id, user.id, note],
    );
    await audit({
      user, action: "conflict.resolve", entity: "sync_conflict", entityId: id,
      summary: note ?? "", ip: clientIp(req),
    });
    return ok({ id, resolved: true });
  } catch (err) {
    return handleError(err);
  }
}
