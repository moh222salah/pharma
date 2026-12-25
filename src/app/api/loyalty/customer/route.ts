import { customerSnapshot, redeemableValue, loyaltySettings, searchCustomers } from "@/lib/loyalty";
import { assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser, str } from "@/lib/api";
import { one } from "@/lib/db";

export const dynamic = "force-dynamic";

/** The cashier's customer control: search by phone or name, and read the attached customer's snapshot. */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "pos.sell");
    const url = new URL(req.url);
    const q = str(url.searchParams.get("q"), 80);
    const id = str(url.searchParams.get("id"), 64);
    if (id) {
      const snapshot = await customerSnapshot(id);
      if (!snapshot) return ok({ customer: null });
      const settings = await loyaltySettings();
      const lastTotal = Number((await one<{ t: string }>(`select coalesce(total,0)::text as t from sales where customer_id = $1 and status <> 'void' order by created_at desc limit 1`, [id]))?.t ?? 0);
      return ok({ customer: snapshot, settings, quote: redeemableValue(lastTotal, snapshot.points, settings) });
    }
    return ok({ customers: q ? await searchCustomers(q) : [] });
  } catch (err) { return handleError(err); }
}
