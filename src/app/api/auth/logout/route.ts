import { destroySession, getSessionUser } from "@/lib/auth";
import { audit, clientIp } from "@/lib/audit";
import { handleError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    await destroySession();
    if (user) await audit({ user, action: "auth.logout", entity: "user", entityId: user.id, ip: clientIp(req) });
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
