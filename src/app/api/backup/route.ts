import { beginScoped, connect } from "@/lib/db";
import { audit, clientIp } from "@/lib/audit";
import { HttpError } from "@/lib/rbac";
import { handleError, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Live sign-in material never leaves the server. */
const SKIP = new Set(["sessions", "login_attempts", "tenant_role_templates", "tenant_permission_templates"]);
const STRIP: Record<string, string> = { users: "password_hash" };
/** A settings key that carries a credential stays in the database. */
const SECRET_KEY = /token|secret|password|passcode|api_?key|private/i;

/** The whole shop as one gzipped file of JSON lines, for the owner only. One repeatable-read
    transaction, so a sale rung while the file is being written is either wholly in it or not. */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    if (user.role !== "owner") throw new HttpError(403, "forbidden");
    await audit({ user, action: "backup.export", entity: "backup", entityId: "full", ip: clientIp(req) });

    const lines: string[] = [];
    const client = await connect();
    try {
      await beginScoped(client, "isolation level repeatable read read only");
      const tables = (await client.query(
        `select table_name from information_schema.tables
          where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
      )).rows.map((r) => r.table_name as string).filter((name) => !SKIP.has(name));
      lines.push(JSON.stringify({ format: "pharma-backup-1", created_at: new Date().toISOString(), tables }));
      for (const table of tables) {
        const drop = STRIP[table];
        const row = drop ? `(to_jsonb(t) - '${drop}')::text` : "row_to_json(t)::text";
        const { rows } = await client.query(`select ${row} as j from "${table.replace(/"/g, "")}" t`);
        for (const r of rows) if (table !== "settings" || !SECRET_KEY.test(JSON.parse(r.j).key)) lines.push(`{"t":${JSON.stringify(table)},"r":${r.j}}`);
      }
      await client.query("commit");
    } catch (err) {
      await client.query("rollback");
      throw err;
    } finally {
      client.release();
    }

    const body = new Blob([lines.join("\n"), "\n"]).stream().pipeThrough(new CompressionStream("gzip"));
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    return new Response(body, {
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="pharma-backup-${stamp}.jsonl.gz"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
