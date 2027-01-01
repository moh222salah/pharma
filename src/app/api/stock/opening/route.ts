import { one, q, tx } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Opening stock: one stated quantity for every active product, written once, as a receipt.
    It refuses to run twice — a second run would double a shelf that is already counted. */
export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "settings.manage");
    const body = await readJson(req);
    const qty = Math.floor(num(body.quantity));
    const branchId = user.role === "owner" ? user.active_branch_id ?? user.branch_id : user.branch_id;
    if (!branchId) return fail(400, "no_branch");
    if (!(qty > 0) || qty > 100000) return fail(400, "invalid_quantity");
    if (body.confirm !== true) return fail(400, "confirmation_required");

    const done = await one<{ value: string }>(`select value from settings where key = 'opening_stock_done'`);
    if (done?.value === "true") return fail(409, "opening_stock_already_done");

    const result = await tx(async (c) => {
      const { rows } = await c.query(
        `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier, opening_stock)
         select p.id, $1, 'OPENING', null, $2, null, 'OPENING-STOCK', true
           from products p where p.active
         on conflict do nothing
         returning id, product_id`, [branchId, qty]);
      await c.query(
        `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, created_by)
         select $1, r.product_id, r.id, $2, 'receive', 'opening_stock', $3
           from jsonb_to_recordset($4::jsonb) as r(id uuid, product_id uuid)`,
        [branchId, qty, user.id, JSON.stringify(rows)]);
      await c.query(`insert into settings (key, value) values ('opening_stock_done','true')
        on conflict (org_id, key) do update set value = 'true'`);
      return { products: rows.length, quantity: qty };
    });
    await audit({ user, action: "stock.opening", entity: "branch", entityId: branchId,
      summary: `${result.products} products at ${result.quantity} each`, ip: clientIp(req) });
    return ok(result);
  } catch (err) { return handleError(err); }
}
