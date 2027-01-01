import { rebuildBalances } from "@/lib/loyalty";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { handleError, ok, requireEditor, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Replay the ledger. A balance that disagrees with the ledger is a bug, not a fact. */
export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "settings.manage");
    const result = await rebuildBalances();
    await audit({ user, action: "loyalty.rebuild", entity: "points_ledger", summary: `${result.customers} customers · ${result.entries} entries`, ip: clientIp(req) });
    return ok(result);
  } catch (err) { return handleError(err); }
}
