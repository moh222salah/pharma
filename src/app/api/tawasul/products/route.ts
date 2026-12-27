import { requireUser, ok, handleError } from "@/lib/api";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const me = await requireUser();
    const term = new URL(req.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
    if (term.length < 2) return ok({ products: [] });
    const products = await q(
      `select p.id,p.sku,p.barcode,p.name_ar,p.name_en,p.category,p.form,p.unit,coalesce(pp.branch_id,$1::uuid) as branch_id,
              coalesce(pp.price,0)::text as price,
              coalesce(br.name_ar,'—') as branch_name_ar, coalesce(br.name_en,'—') as branch_name_en,
              coalesce(sum(b.qty_on_hand) filter(where b.expiry_date is null or b.expiry_date >= current_date),0)::int as stock
         from products p
         left join product_prices pp on pp.product_id=p.id
           and ($1::uuid is null or pp.branch_id=$1::uuid)
         left join batches b on b.product_id=p.id and b.branch_id=coalesce(pp.branch_id,$1::uuid)
         left join branches br on br.id=coalesce(pp.branch_id,$1::uuid)
        where p.active and ($1::uuid is not null or pp.branch_id is not null) and (p.name_ar ilike '%'||$2||'%' or p.name_en ilike '%'||$2||'%'
          or p.sku ilike '%'||$2||'%' or coalesce(p.barcode,'') ilike '%'||$2||'%')
        group by p.id,pp.branch_id,pp.price,br.name_ar,br.name_en order by p.name_ar limit 20`,
      [me.role === "owner" && !me.active_branch_id ? null : me.active_branch_id ?? me.branch_id, term],
    );
    return ok({ products });
  } catch (err) {
    return handleError(err);
  }
}
