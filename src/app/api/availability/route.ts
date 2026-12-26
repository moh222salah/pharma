import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Where an item actually is. A pharmacist at one branch can see another branch's shelf
 * before promising a customer anything, and knows which branch is worth a transfer.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    // Where an item sits and how much of it is on each shelf is a stock figure.
    assertCan(user, "availability.view");
    const url = new URL(req.url);
    const term = (url.searchParams.get("q") ?? "").trim();
    const productId = url.searchParams.get("product_id");

    if (productId) {
      const branches = await q(
        `select br.id as branch_id, br.name_ar, br.code,
                coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)), 0)::int as available,
                coalesce(sum(b.qty_on_hand) filter (where b.expiry_date < (now() at time zone 'Africa/Cairo')::date), 0)::int as expired,
                min(b.expiry_date) filter (where b.qty_on_hand > 0 and (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)) as nearest_expiry
           from branches br
           join products p on p.id = $1::uuid and p.active
           left join batches b on b.branch_id = br.id and b.product_id = p.id
          where br.active
          group by br.id, br.name_ar, br.code
          order by available desc, br.code`,
        [productId],
      );
      return ok({ branches });
    }

    if (term.length < 2) return ok({ items: [] });
    // The answer a pharmacist needs is per branch, so it comes with the item: how much can be
    // sold at each branch, how much is expired there, and the nearest expiry on that shelf.
    const items = await q(
      `select p.id, p.sku, p.name_ar, p.name_en, p.category,
              coalesce(sum(x.available), 0)::int as total,
              coalesce(json_agg(json_build_object(
                         'branch_id', br.id, 'branch', br.name_ar, 'code', br.code,
                         'available', x.available, 'expired', x.expired,
                         'nearest_expiry', x.nearest)
                       order by x.available desc, br.code)
                       filter (where x.available > 0 or x.expired > 0), '[]') as branches
         from products p
         cross join branches br
         left join lateral (
           select coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)), 0)::int as available,
                  coalesce(sum(b.qty_on_hand) filter (where b.expiry_date < (now() at time zone 'Africa/Cairo')::date), 0)::int as expired,
                  min(b.expiry_date) filter (where b.qty_on_hand > 0 and (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)) as nearest
             from batches b
            where b.product_id = p.id and b.branch_id = br.id
         ) x on true
        where p.active and br.active
          and (p.name_ar ilike $1 or p.name_en ilike $1 or p.sku ilike $1 or coalesce(p.barcode,'') = $2)
        group by p.id
        order by total desc, p.name_ar
        limit 20`,
      [`%${term}%`, term],
    );
    return ok({ items });
  } catch (err) {
    return handleError(err);
  }
}
