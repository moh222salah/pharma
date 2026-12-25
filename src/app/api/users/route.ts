import { randomUUID } from "node:crypto";
import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";
import { hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    assertCan(user, "users.manage");
    const rows = await q(
      `select u.id, u.email, u.name, u.role, u.active, u.branch_id, b.name_ar as branch_ar, b.name_en as branch_en
         from users u left join branches b on b.id = u.branch_id order by u.created_at`,
    );
    return ok({ users: rows });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "users.manage");
    const body = await readJson(req);
    const email = str(body.email, 200)?.toLowerCase();
    const name = str(body.name, 120);
    const role = str(body.role, 20);
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !name || !role || password.length < 10) return fail(400, "missing_fields");
    // Any role that exists is assignable: the three built-ins and whatever he has created since.
    const known = await q<{ key: string }>(`select key from roles where voided_at is null and key = $1`, [role]);
    if (!known.length) return fail(400, "bad_role");
    const id = randomUUID();
    await q(
      `insert into users (id, email, name, password_hash, role, branch_id) values ($1,$2,$3,$4,$5,$6)`,
      [id, email, name, hashPassword(password), role, str(body.branch_id, 64)],
    );
    await audit({ user, action: "user.create", entity: "user", entityId: id, summary: `${email} as ${role}`, ip: clientIp(req) });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "users.manage");
    const body = await readJson(req);
    const id = str(body.id, 64);
    if (!id) return fail(400, "missing_id");
    if (id === user.id) return fail(400, "cannot_edit_self");
    const fields: string[] = [];
    const values: unknown[] = [];
    if (typeof body.active === "boolean") { values.push(body.active); fields.push(`active = $${values.length}`); }
    const nextRole = str(body.role, 20);
    if (nextRole) {
      const known = await q<{ key: string }>(`select key from roles where voided_at is null and key = $1`, [nextRole]);
      if (!known.length) return fail(400, "bad_role");
      values.push(nextRole); fields.push(`role = $${values.length}`);
    }
    if (typeof body.password === "string" && body.password.length >= 10) {
      values.push(hashPassword(body.password)); fields.push(`password_hash = $${values.length}`);
    }
    if (!fields.length) return fail(400, "nothing_to_update");
    values.push(id);
    await q(`update users set ${fields.join(", ")} where id = $${values.length}`, values);
    await audit({ user, action: "user.update", entity: "user", entityId: id, summary: fields.join(", "), ip: clientIp(req) });
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
