import { handleError, ok, requireUser } from "@/lib/api";
import { one } from "@/lib/db";
import { assertCan } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** Live operational alert counts, scoped to the user's permitted branch. */
export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const isOwner = user.role === "owner";
    const branchId = user.branch_id ?? null;
    if (!isOwner && !branchId) return ok({ expiry: 0, low_stock: 0 });
    const [expiry, lowStock] = await Promise.all([
      one<{ count: number }>(
        `select count(*)::int as count
           from batches b join products p on p.id = b.product_id and p.active
           join branches br on br.id = b.branch_id and not br.is_test
          where b.qty_on_hand > 0 and b.expiry_date between current_date and current_date + 90
            and ($2::boolean or b.branch_id = $1::uuid)`, [branchId, isOwner]),
      one<{ count: number }>(
        `select count(*)::int as count from (
           select p.id from products p
             left join batches b on b.product_id = p.id
               and ($2::boolean or b.branch_id = $1::uuid)
               and exists (select 1 from branches br where br.id = b.branch_id and not br.is_test)
            where p.active and p.min_stock > 0
            group by p.id having coalesce(sum(b.qty_on_hand),0) <= p.min_stock
         ) low_stock`, [branchId, isOwner]),
    ]);
    return ok({ expiry: Number(expiry?.count ?? 0), low_stock: Number(lowStock?.count ?? 0) });
  } catch (error) { return handleError(error); }
}
