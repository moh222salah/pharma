import { randomUUID } from "node:crypto";
import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "purchases.manage");
    const suppliers = await q(`select id, name, phone, notes, active from suppliers order by name`);
    return ok({ suppliers });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "purchases.manage");
    const body = await readJson(req);
    const name = str(body.name, 200);
    if (!name) return fail(400, "missing_name");
    const id = randomUUID();
    await q(`insert into suppliers (id, name, phone, notes) values ($1,$2,$3,$4)`,
      [id, name, str(body.phone, 40), str(body.notes, 300)]);
    await audit({ user, action: "supplier.create", entity: "supplier", entityId: id, summary: name, ip: clientIp(req) });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}
