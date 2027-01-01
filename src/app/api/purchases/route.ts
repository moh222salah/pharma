import { randomUUID } from "node:crypto";
import { q, tx } from "@/lib/db";
import { assertBranch, assertCan, can, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    // Reading the list is one permission; changing it is another. A requester may look.
    if (!can(user, "purchases.manage") && !can(user, "purchases.view")) throw new HttpError(403, "forbidden");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || (user.role === "owner" ? null : user.branch_id);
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
    const user = await requireEditor();
    // A requester raises a request; only a manager turns it into an order. The status is decided
    // here from the permission, never from the body, so a requester cannot post "ordered".
    // The request is stored as `draft`: the table's CHECK constraint allows draft, ordered, partial,
    // received and cancelled, and adding a `requested` state is a schema change of its own.
    const mayManage = can(user, "purchases.manage");
    if (!mayManage && !can(user, "purchases.request")) throw new HttpError(403, "forbidden");
    const body = await readJson(req);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!branchId || !lines.length) return fail(400, "missing_fields");
    assertBranch(user, branchId);

    const result = await tx(async (c) => {
      const id = randomUUID();
      const number = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${id.slice(0, 4).toUpperCase()}`;
      await c.query(
        `insert into purchases (id, branch_id, supplier_id, number, invoice_no, status, notes, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, branchId, str(body.supplier_id, 64), number, str(body.invoice_no, 60), mayManage ? "ordered" : "draft", str(body.notes, 300), user.id],
      );
      for (const l of lines) {
        const qty = Math.round(num(l.qty_ordered));
        if (!l.product_id || qty <= 0) continue;
        await c.query(
          `insert into purchase_lines (purchase_id, product_id, qty_ordered, cost)
           values ($1,$2,$3,$4)`,
          [id, l.product_id, qty, l.cost === undefined ? null : num(l.cost)],
        );
      }
      return { id, number };
    });

    await audit({ user, action: mayManage ? "purchase.create" : "purchase.request", entity: "purchase", entityId: result.id, summary: result.number, ip: clientIp(req) });
    return ok({ ok: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
