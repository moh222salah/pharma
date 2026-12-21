import { q } from "./db";
import type { SessionUser } from "./auth";

export async function audit(opts: {
  user?: SessionUser | null;
  action: string;
  entity?: string;
  entityId?: string;
  summary?: string;
  ip?: string | null;
}) {
  await q(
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
}

export function clientIp(req: Request): string | null {
  const h = req.headers;
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    null
  );
}
