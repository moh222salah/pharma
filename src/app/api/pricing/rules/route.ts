import { q } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireUser, num, str } from "@/lib/api";
export const dynamic = "force-dynamic";
export async function GET(req:Request) {
 try {
  const user=await requireUser();assertCan(user,"prices.write");
  const url=new URL(req.url),branchId=url.searchParams.get("branch_id")||user.active_branch_id||user.branch_id;
  if(!branchId)return ok({rule:null,reason:"branch_required"});
  assertBranch(user,branchId);
  const rows=await q("select * from branch_pricing_rules where branch_id=$1",[branchId]);
  return ok({rule:rows[0]??{branch_id:branchId,mode:"manual",markup_percent:"0",rounding_step:"0.50",cap_at_market_reference:false,auto_apply:false}});
 }catch(err){return handleError(err);}
}
export async function POST(req:Request) {
 try {
  const user=await requireUser();assertCan(user,"prices.write");
  const body=await readJson(req),branchId=str(body.branch_id,64)||user.branch_id;
  if(!branchId)return fail(400,"branch_required");
  assertBranch(user,branchId);
  const mode=str(body.mode,20)||"manual",markup=num(body.markup_percent),step=num(body.rounding_step)||0.5;
  if(!["manual","cost_plus"].includes(mode))return fail(400,"invalid_pricing_mode");
  if(markup<0||markup>500||step<=0||step>10000)return fail(400,"invalid_pricing_parameters");
  if(body.auto_apply===true)return fail(400,"automatic_price_application_disabled_for_regulated_medicines");
  const rows=await q(`insert into branch_pricing_rules(branch_id,mode,markup_percent,rounding_step,cap_at_market_reference,auto_apply,updated_by,updated_at)
   values($1,$2,$3,$4,$5,false,$6,now())
   on conflict(branch_id) do update set mode=excluded.mode,markup_percent=excluded.markup_percent,
    rounding_step=excluded.rounding_step,cap_at_market_reference=excluded.cap_at_market_reference,
    auto_apply=false,updated_by=excluded.updated_by,updated_at=now() returning *`,
   [branchId,mode,markup,step,body.cap_at_market_reference===true,user.id]);
  await audit({user,action:"pricing.rule.update",entity:"branch_pricing_rule",entityId:branchId,summary:mode+" / "+markup+"%",ip:clientIp(req)});
  return ok({rule:rows[0],auto_apply:false});
 }catch(err){return handleError(err);}
}
