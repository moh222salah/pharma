import { q } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
 try {
  const user=await requireUser();assertCan(user,"prices.write");
  const url=new URL(req.url),branchId=url.searchParams.get("branch_id")||user.active_branch_id||user.branch_id;
  if(!branchId)return ok({suggestions:[],reason:"branch_required"});
  assertBranch(user,branchId);
  const rows=await q(`select p.id,p.sku,p.name_ar,p.name_en,pp.price::text as current_price,
    cost_data.cost::text as latest_unit_cost,p.market_price::text as market_reference_price,
    p.market_price_seen_on,r.mode,r.markup_percent::text,r.rounding_step::text,r.cap_at_market_reference,
    case when r.mode='cost_plus' and cost_data.cost is not null then
      round((cost_data.cost*(1+r.markup_percent/100)/r.rounding_step))*r.rounding_step else null end as suggested_price
   from products p
   left join product_prices pp on pp.product_id=p.id and pp.branch_id=$1
   left join lateral (select b.cost from batches b where b.product_id=p.id and b.branch_id=$1 and b.cost>0
     order by b.received_at desc limit 1) cost_data on true
   left join branch_pricing_rules r on r.branch_id=$1
   where p.active=true and p.catalogue_status<>'candidate'
   order by p.name_ar`,[branchId]);
  const suggestions=rows.map((r:any)=>{
   let price=r.suggested_price===null?null:Number(r.suggested_price);
   if(price!==null&&r.cap_at_market_reference&&r.market_reference_price&&Number(r.market_reference_price)>0)
    price=Math.min(price,Number(r.market_reference_price));
   return {...r,suggested_price:price===null?null:price.toFixed(2),market_reference_is_regulatory_ceiling:false};
  });
  return ok({branch_id:branchId,suggestions,auto_apply:false});
 }catch(err){return handleError(err);}
}
