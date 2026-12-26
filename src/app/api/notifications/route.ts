import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { requireUser } from "@/lib/api";
import { can } from "@/lib/rbac";

export const dynamic = "force-dynamic";

/** What the shop's bell has to say, counted from the shop's own books. */
export async function GET() {
  try {
    const user = await requireUser();
    const branchId = user.branch_id;
    // A count of the shelf or of what is about to expire is a stock figure: it is not counted for
    // a role that may not see stock at all, so the bell never carries one to the till.
    const seesStock = can(user, "stock.view");
    const seesExpiry = can(user, "expiry.view");
    const low = seesStock ? await one<{ c: number }>(
      `select count(*)::int c from (
         select b.product_id, sum(b.qty_on_hand) as qty, max(coalesce(p.min_stock,0)) as min_stock
           from batches b join products p on p.id = b.product_id
          where b.branch_id = $1
          group by b.product_id
         having sum(b.qty_on_hand) <= max(coalesce(p.min_stock,0))
       ) t`,
      [branchId],
    ) : null;
    const expiring = seesExpiry ? await one<{ c: number }>(
      `select count(*)::int c from batches b
        where b.branch_id = $1 and b.qty_on_hand > 0
          and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90`,
      [branchId],
    ) : null;
    const out = seesStock ? await one<{ c: number }>(
      `select count(*)::int c from products p
        where not exists (select 1 from batches b where b.product_id = p.id and b.branch_id = $1 and b.qty_on_hand > 0)`,
      [branchId],
    ) : null;
    return NextResponse.json({ low_stock: low?.c ?? 0, expiring: expiring?.c ?? 0, out_of_stock: out?.c ?? 0 });
  } catch {
    return NextResponse.json({ low_stock: 0, expiring: 0, out_of_stock: 0 });
  }
}
