import { randomUUID } from "node:crypto";
import { q, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "purchases.manage");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || (user.role === "owner" ? null : user.branch_id);
    if (user.role !== "owner" && !branchId) return fail(403, "branch_forbidden");
    if (branchId) assertBranch(user, branchId);
    const purchases = await q(
      `select p.id, p.number, p.invoice_no, p.status, p.created_at, p.received_at,
              s.name as supplier, b.name_ar as branch_ar,
              (select count(*)::int from purchase_lines l where l.purchase_id = p.id) as lines,
              (select coalesce(sum(l.qty_ordered),0)::int from purchase_lines l where l.purchase_id = p.id) as ordered,
              (select coalesce(sum(l.qty_received),0)::int from purchase_lines l where l.purchase_id = p.id) as received
         from purchases p
         left join suppliers s on s.id = p.supplier_id
         join branches b on b.id = p.branch_id
        where ($1::uuid is null or p.branch_id = $1::uuid)
        order by p.created_at desc limit 50`,
      [branchId],
    );
    return ok({ purchases });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "purchases.manage");
    const body = await readJson(req);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!branchId || !lines.length) return fail(400, "missing_fields");
    if (lines.some((line: any) => !str(line.product_id, 64) || !Number.isInteger(num(line.qty_ordered)) || num(line.qty_ordered) <= 0 || (line.cost !== undefined && (!Number.isFinite(Number(line.cost)) || Number(line.cost) < 0)))) return fail(400, "invalid_purchase_lines");
    assertBranch(user, branchId);

    const result = await tx(async (c) => {
      const id = randomUUID();
      const number = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${id.slice(0, 4).toUpperCase()}`;
      await c.query(
        `insert into purchases (id, branch_id, supplier_id, number, invoice_no, status, notes, created_by)
         values ($1,$2,$3,$4,$5,'ordered',$6,$7)`,
        [id, branchId, str(body.supplier_id, 64), number, str(body.invoice_no, 60), str(body.notes, 300), user.id],
      );
      for (const l of lines) {
        const qty = num(l.qty_ordered);
        await c.query(
          `insert into purchase_lines (purchase_id, product_id, qty_ordered, cost)
           values ($1,$2,$3,$4)`,
          [id, l.product_id, qty, l.cost === undefined ? null : num(l.cost)],
        );
      }
      return { id, number };
    });

    await audit({ user, action: "purchase.create", entity: "purchase", entityId: result.id, summary: result.number, ip: clientIp(req) });
    return ok({ ok: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
