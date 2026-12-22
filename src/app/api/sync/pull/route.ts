import { q } from "@/lib/db";
import { assertBranch } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * What the device pulls: the catalogue, prices and per-branch stock for its branch,
 * plus the cursor to send back next time. Rows carry their own updated time so a
 * device can tell what changed since its last pull.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    if (!branchId) return ok({ products: [], cursor: new Date().toISOString() });
    assertBranch(user, branchId);
    const cursor = url.searchParams.get("cursor");

    const products = await q(
      `select p.id, p.sku, p.barcode, p.name_ar, p.name_en, p.tax_rate::text, p.active,
              pp.price::text as price, coalesce(pp.updated_at, p.created_at) as price_updated_at,
              (select coalesce(json_agg(json_build_object(
                 'id', b.id, 'batch_no', b.batch_no,
                 'expiry_date', to_char(b.expiry_date,'YYYY-MM-DD'),
                 'qty_on_hand', b.qty_on_hand,
                 'expired', b.expiry_date < (now() at time zone 'Africa/Cairo')::date
               ) order by b.expiry_date), '[]'::json)
                 from batches b where b.product_id = p.id and b.branch_id = $1::uuid and b.qty_on_hand <> 0) as batches
         from products p
         left join product_prices pp on pp.product_id = p.id and pp.branch_id = $1::uuid
        where p.active
          and ($2::timestamptz is null or coalesce(pp.updated_at, p.created_at) > $2::timestamptz)
        order by p.name_ar`,
      [branchId, cursor],
    );

    const customers = await q(
      `select c.id, c.name, c.phone,
              coalesce((select sum(case when l.kind = 'charge' then l.amount else -l.amount end)
                          from customer_ledger l where l.customer_id = c.id), 0)::text as balance
         from customers c where c.active order by c.name limit 500`,
    );

    return ok({ branch_id: branchId, products, customers, cursor: new Date().toISOString() });
  } catch (err) {
    return handleError(err);
  }
}
