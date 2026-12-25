import { one, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Provision one stable till code per browser installation and branch before it is used offline. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "pos.sell");
    const body = await readJson(req);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const deviceId = str(body.device_id, 80);
    const installationId = str(body.installation_id, 36);
    if (!branchId || !deviceId || !installationId || !/^[0-9a-f-]{36}$/i.test(installationId)) {
      return fail(400, "invalid_device_registration");
    }
    assertBranch(user, branchId);
    const branch = await one<{ code: string }>(`select code from branches where id = $1 and active and not is_test`, [branchId]);
    if (!branch || !/^[A-Z0-9]{2,8}$/i.test(branch.code)) return fail(409, "invalid_branch_code");

    const deviceCode = await tx(async (c) => {
      await c.query(
        `insert into branch_counters (branch_id) values ($1) on conflict (branch_id) do nothing`,
        [branchId],
      );
      // Serialize registrations for this exact installation; concurrent tabs get the same code.
      await c.query(`select pg_advisory_xact_lock(hashtext($1), hashtext($2))`, [branchId, installationId]);
      const existing = await c.query(
        `select device_code from branch_devices where branch_id = $1 and installation_id = $2 for update`,
        [branchId, installationId],
      );
      if (existing.rows[0]) {
        await c.query(
          `update branch_devices set device_id = $3 where branch_id = $1 and installation_id = $2`,
          [branchId, installationId, deviceId],
        );
        return String(existing.rows[0].device_code);
      }
      const allocated = await c.query(
        `update branch_counters set device_seq = device_seq + 1
          where branch_id = $1 and device_seq < 9999 returning device_seq`,
        [branchId],
      );
      if (!allocated.rows[0]) throw new Error("branch_device_codes_exhausted");
      const code = String(allocated.rows[0].device_seq).padStart(2, "0");
      await c.query(
        `insert into branch_devices (branch_id, installation_id, device_id, device_code)
         values ($1,$2,$3,$4)`,
        [branchId, installationId, deviceId, code],
      );
      return code;
    });

    return ok({ branch_id: branchId, branch_code: branch.code.toUpperCase(), device_code: deviceCode });
  } catch (err) {
    return handleError(err);
  }
}
