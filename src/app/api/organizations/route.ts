import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { audit, clientIp } from "@/lib/audit";
import { runWithTenant } from "@/lib/tenant";
import { systemQ, systemTx } from "@/lib/system-db";
import { HttpError } from "@/lib/rbac";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

/**
 * Organizations: the institutions this installation serves.
 *
 * Creating one is the only operation in the product that spans organizations, so it is fenced
 * twice: the person asking has to be a platform administrator (the account that owns the
 * installation, not every shop owner), and the whole creation happens in one transaction on the
 * system door. An organization that exists without an owner, a first branch or its settings would
 * be a half-built tenant, so either all of it lands or none of it does.
 */

export async function GET() {
  try {
    const user = await requireUser();
    if (!user.platform_admin || user.role !== "owner") throw new HttpError(403, "forbidden");
    const rows = await systemQ<{ id: string; slug: string; name: string; status: string; created_at: string; branches: number; users: number }>(
      `select o.id, o.slug, o.name, o.status, o.created_at,
              (select count(*)::int from branches b where b.org_id = o.id) as branches,
              (select count(*)::int from users u where u.org_id = o.id) as users
         from organizations o order by o.created_at`,
    );
    return ok({ organizations: rows });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    if (!user.platform_admin || user.role !== "owner") throw new HttpError(403, "forbidden");
    const body = await readJson(req);

    const name = str(body.name, 120);
    const slug = str(body.slug, 40)?.toLowerCase();
    const ownerEmail = str(body.owner_email, 200)?.toLowerCase();
    const ownerName = str(body.owner_name, 120);
    const branchName = str(body.branch_name, 120) ?? name;
    if (!name || !slug || !ownerEmail || !ownerName) return fail(400, "missing_fields");
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) return fail(400, "bad_slug");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ownerEmail)) return fail(400, "bad_email");

    // The password is generated here and returned once, to the person creating the organization.
    // It is stored only as a hash, so nobody can read it back afterwards.
    const password = randomBytes(15).toString("base64url");
    const passwordHash = hashPassword(password);

    const created = await systemTx(async (c) => {
      const existing = await c.query(`select 1 from organizations where slug = $1`, [slug]);
      if (existing.rowCount) throw new HttpError(409, "slug_taken");

      const org = (await c.query<{ id: string }>(
        `insert into organizations (slug, name) values ($1,$2) returning id`, [slug, name],
      )).rows[0];

      // The roles and their permissions are the shop's own copy: editing a role in one organization
      // can never change another's, and a new organization starts from the same defaults.
      await c.query(
        `insert into roles (org_id, key, name_ar, name_en, is_system, locked)
         select $1, key, name_ar, name_en, is_system, locked from roles where org_id = $2`,
        [org.id, user.org_id],
      );
      await c.query(
        `insert into role_permissions (org_id, role_key, perm)
         select $1, role_key, perm from role_permissions where org_id = $2`,
        [org.id, user.org_id],
      );

      const branch = (await c.query<{ id: string }>(
        `insert into branches (org_id, code, name_ar, name_en, short_code) values ($1,'B1',$2,$2,'1') returning id`,
        [org.id, branchName],
      )).rows[0];

      const owner = (await c.query<{ id: string }>(
        `insert into users (org_id, email, name, password_hash, role, branch_id, active)
         values ($1,$2,$3,$4,'owner',$5,true) returning id`,
        [org.id, ownerEmail, ownerName, passwordHash, branch.id],
      )).rows[0];

      await c.query(
        `insert into settings (org_id, key, value) values ($1,'shop',$2)
         on conflict (org_id, key) do nothing`,
        [org.id, JSON.stringify({ name_ar: name, name_en: name, currency: "EGP", whatsapp: "" })],
      );
      await c.query(`insert into loyalty_settings (org_id) values ($1) on conflict do nothing`, [org.id]);

      return { org, branch, owner };
    });

    // The audit entry belongs to the organization that was created, so it is written inside it.
    await runWithTenant({ orgId: created.org.id, userId: user.id }, () =>
      audit({
        user, action: "org.create", entity: "organization", entityId: created.org.id,
        summary: `${slug} / ${ownerEmail}`, ip: clientIp(req),
      }),
    );

    return ok({
      organization: { id: created.org.id, slug, name },
      branch_id: created.branch.id,
      owner: { id: created.owner.id, email: ownerEmail },
      // Shown once. It is not stored anywhere in readable form.
      owner_password: password,
    });
  } catch (err) {
    return handleError(err);
  }
}
