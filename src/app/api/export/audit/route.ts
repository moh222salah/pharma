import { q } from "@/lib/db";
import { handleError, requireUser } from "@/lib/api";
import { assertCan } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function csv(rows: Record<string, unknown>[], columns: string[]): string {
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.join(",");
  const body = rows.map((r) => columns.map((c) => escape(r[c])).join(",")).join("\n");
  // A byte order mark so Excel opens Arabic in the right encoding.
  return `\uFEFF${head}\n${body}\n`;
}

/** The audit log as a file the owner can hand to an accountant or an inspector. */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "audit.read");
    const url = new URL(req.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const rows = await q<any>(
      `select a.created_at, a.actor_name as user_name, a.role, a.action, a.entity, a.entity_id, a.summary, a.ip
         from audit_log a
        where ($1::timestamptz is null or a.created_at >= $1::timestamptz)
          and ($2::timestamptz is null or a.created_at <= $2::timestamptz)
        order by a.created_at desc
        limit 20000`,
      [from, to],
    );
    const text = csv(rows, ["created_at", "user_name", "role", "action", "entity", "entity_id", "summary", "ip"]);
    return new Response(text, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="audit-log.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
