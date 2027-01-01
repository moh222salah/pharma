import { q } from "./db";
import { runWithTenant, tenantContext } from "./tenant";
import type { SessionUser } from "./auth";

export async function audit(opts: {
  user?: SessionUser | null;
  action: string;
  entity?: string;
  entityId?: string;
  summary?: string;
  ip?: string | null;
}) {
  const write = () => q(
    `insert into audit_log (actor_id, actor_name, role, action, entity, entity_id, summary, ip)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      opts.user?.id ?? null,
      opts.user?.name ?? "system",
      opts.user?.role ?? null,
      opts.action,
      opts.entity ?? null,
      opts.entityId ?? null,
      opts.summary ?? null,
      opts.ip ?? null,
    ],
  );
  // Sign-out writes its entry after the session is gone, so the cookie can no longer name the
  // organization. The person it is about still does.
  const orgId = opts.user?.org_id;
  if (orgId && !tenantContext()?.client) await runWithTenant({ orgId, userId: opts.user!.id }, write);
  else await write();
}

export function clientIp(req: Request): string | null {
  const h = req.headers;
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    null
  );
}
