import { one, q } from "@/lib/db";
import { assertBranch, assertCan, assertOwnRecord } from "@/lib/rbac";
import { fail, handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    assertCan(user, "sales.view");
    const { id } = await ctx.params;
    const sale = await one<any>(`select * from sales where id = $1`, [id]);
    if (!sale) return fail(404, "not_found");
    assertBranch(user, sale.branch_id);
    // A cashier reads the invoice he rang, not the one at the till beside him.
    assertOwnRecord(user, sale.cashier_id);
    const lines = await q(
      `select sl.id, sl.product_id, sl.qty, sl.refunded_qty, sl.unit_price::text, sl.line_total::text, sl.name_snapshot
         from sale_lines sl where sl.sale_id = $1`,
      [id],
    );
    return ok({ sale, lines });
  } catch (err) {
    return handleError(err);
  }
}
