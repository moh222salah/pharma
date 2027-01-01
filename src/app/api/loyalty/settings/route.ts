import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser } from "@/lib/api";
import { loyaltySettings } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser();
    return ok({ settings: await loyaltySettings() });
  } catch (err) { return handleError(err); }
}

/** Changing the programme's rates is a manager's decision, and it is audited. */
export async function PATCH(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "settings.manage");
    const body = await readJson(req);
    const earn = num(body.earn_per_point_egp);
    const value = num(body.point_value_egp);
    const cap = num(body.max_redeem_percent);
    if (!(earn > 0) || !(value > 0) || !(cap >= 0 && cap <= 100)) return fail(400, "invalid_settings");
    await q(
      `update loyalty_settings set earn_per_point_egp = $1, point_value_egp = $2, max_redeem_percent = $3,
              tiers_enabled = $4, updated_at = now(), updated_by = $5 where organization = 'default'`,
      [earn, value, cap, !!body.tiers_enabled, user.id]);
    await audit({ user, action: "loyalty.settings", entity: "loyalty_settings", summary: `earn ${earn} · value ${value} · cap ${cap}%`, ip: clientIp(req) });
    return ok({ settings: await loyaltySettings() });
  } catch (err) { return handleError(err); }
}
