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
    assertCan(user, "products.read");
    const url = new URL(req.url);
    const term = (url.searchParams.get("q") ?? "").trim();
    const productId = url.searchParams.get("product_id");

    if (productId) {
      const branches = await q(
        `select br.id as branch_id, br.name_ar, br.code,
                coalesce(sum(b.qty_on_hand) filter (where b.expiry_date >= current_date), 0)::int as available,
                coalesce(sum(b.qty_on_hand) filter (where b.expiry_date < current_date), 0)::int as expired,
                min(b.expiry_date) filter (where b.qty_on_hand > 0 and b.expiry_date >= current_date) as nearest_expiry
           from branches br
           left join batches b on b.branch_id = br.id and b.product_id = $1::uuid
          where br.active
          group by br.id, br.name_ar, br.code
          order by available desc, br.code`,
        [productId],
      );
      return ok({ branches });
    }

    if (term.length < 2) return ok({ items: [] });
    const items = await q(
      `select p.id, p.sku, p.name_ar, p.name_en, p.category,
              coalesce(sum(b.qty_on_hand) filter (where b.expiry_date >= current_date), 0)::int as total,
              coalesce(json_agg(json_build_object('branch', br.name_ar, 'qty', agg.qty) order by br.code) filter (where br.id is not null), '[]') as by_branch
         from products p
         left join batches b on b.product_id = p.id and b.qty_on_hand > 0 and b.expiry_date >= current_date
         left join branches br on br.id = b.branch_id
         left join lateral (
           select sum(x.qty_on_hand)::int as qty from batches x
            where x.product_id = p.id and x.branch_id = br.id and x.expiry_date >= current_date
         ) agg on true
        where p.active and (p.name_ar ilike $1 or p.name_en ilike $1 or p.sku ilike $1 or coalesce(p.barcode,'') = $2)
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
