import { randomUUID } from "node:crypto";
import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireUser();
    const rows = await q(`select id, code, name_ar, name_en, address, phone, active from branches where not is_test order by code`);
    return ok({ branches: rows });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "branches.manage");
    const body = await readJson(req);
    const code = str(body.code, 20);
    const nameAr = str(body.name_ar, 120);
    const nameEn = str(body.name_en, 120) ?? nameAr;
    if (!code || !nameAr) return fail(400, "missing_fields");
    const id = randomUUID();
    await q(
      `insert into branches (id, code, name_ar, name_en, address, phone) values ($1,$2,$3,$4,$5,$6)`,
      [id, code, nameAr, nameEn, str(body.address, 300), str(body.phone, 40)],
    );
    await audit({ user, action: "branch.create", entity: "branch", entityId: id, summary: nameAr, ip: clientIp(req) });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}
