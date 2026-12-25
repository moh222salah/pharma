import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/** What the shop's bell has to say, counted from the shop's own books. */
export async function GET() {
  try {
    const user = await requireUser();
    const branchId = user.branch_id;
    const low = await one<{ c: number }>(
      `select count(*)::int c from (
         select b.product_id, sum(b.qty_on_hand) as qty, max(coalesce(p.min_stock,0)) as min_stock
           from batches b join products p on p.id = b.product_id
          where b.branch_id = $1
          group by b.product_id
         having sum(b.qty_on_hand) <= max(coalesce(p.min_stock,0))
       ) t`,
      [branchId],
    );
    const expiring = await one<{ c: number }>(
      `select count(*)::int c from batches b
        where b.branch_id = $1 and b.qty_on_hand > 0
          and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90`,
      [branchId],
    );
    const out = await one<{ c: number }>(
      `select count(*)::int c from products p
        where not exists (select 1 from batches b where b.product_id = p.id and b.branch_id = $1 and b.qty_on_hand > 0)`,
      [branchId],
    );
    return NextResponse.json({ low_stock: low?.c ?? 0, expiring: expiring?.c ?? 0, out_of_stock: out?.c ?? 0 });
  } catch {
    return NextResponse.json({ low_stock: 0, expiring: 0, out_of_stock: 0 });
  }
}
