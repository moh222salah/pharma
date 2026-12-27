import { q } from "@/lib/db";
import { handleError, requireUser } from "@/lib/api";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";

export const dynamic = "force-dynamic";

/** Every business table, in the order a person would rebuild the shop from: the branches and the
    catalogue first, then the money, then the log. A table that is not here is not business data
    (sessions, login attempts, the sync outbox, the change feed) and does not belong in a copy of
    the shop that leaves the building.
    `users` carries no secret: no password hash and no PIN ever leaves the database in a backup. */
const TABLES: { name: string; cap: number; columns?: string }[] = [
  { name: "branches", cap: 2000 },
  { name: "settings", cap: 5000 },
  { name: "loyalty_settings", cap: 100 },
  { name: "products", cap: 100000 },
  { name: "product_prices", cap: 200000 },
  { name: "batches", cap: 200000 },
  { name: "suppliers", cap: 20000 },
  { name: "purchases", cap: 100000 },
  { name: "purchase_lines", cap: 300000 },
  { name: "customers", cap: 100000 },
  { name: "customer_ledger", cap: 200000 },
  { name: "customer_prescriptions", cap: 100000 },
  { name: "points_ledger", cap: 200000 },
  { name: "sales", cap: 200000 },
  { name: "sale_lines", cap: 400000 },
  { name: "sale_line_batches", cap: 400000 },
  { name: "sale_payments", cap: 200000 },
  { name: "returns", cap: 100000 },
  { name: "return_lines", cap: 200000 },
  { name: "shifts", cap: 50000 },
  { name: "cash_movements", cap: 200000 },
  { name: "stock_movements", cap: 400000 },
  { name: "transfers", cap: 50000 },
  { name: "transfer_lines", cap: 100000 },
  { name: "controlled_register", cap: 200000 },
  { name: "roles", cap: 500 },
  { name: "role_permissions", cap: 5000 },
  { name: "user_permissions", cap: 20000 },
  { name: "users", cap: 5000, columns: "id, name, email, role, branch_id, active, created_at" },
  { name: "audit_log", cap: 20000 },
];

/**
 * One file that is the shop. It is what an owner keeps off the machine: the same rows the app
 * reads, in a shape anything can open, with a manifest that says what was in it and whether a
 * table hit the row cap. Nothing is summarised and nothing is rounded.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "settings.manage");

    const tables: Record<string, unknown[]> = {};
    const truncated: string[] = [];
    for (const t of TABLES) {
      const cols = t.columns ?? "*";
      try {
        const rows = await q<Record<string, unknown>>(
          `select coalesce(json_agg(x), '[]'::json) as rows from (select ${cols} from ${t.name} limit ${t.cap + 1}) x`,
        );
        const arr = (rows[0]?.rows as unknown[]) ?? [];
        if (arr.length > t.cap) {
          truncated.push(t.name);
          tables[t.name] = arr.slice(0, t.cap);
        } else {
          tables[t.name] = arr;
        }
      } catch {
        // A table this install does not have is left out by name, not by silence.
        truncated.push(`${t.name} (missing)`);
      }
    }

    // A settings key that carries a credential is not business data: it stays in the database.
    const SECRET_KEY = /token|secret|password|passcode|api_?key|private/i;
    if (Array.isArray(tables.settings)) {
      const before = tables.settings.length;
      tables.settings = (tables.settings as { key?: string }[]).filter((r) => !SECRET_KEY.test(String(r.key ?? "")));
      if (tables.settings.length !== before) truncated.push("settings (credential keys withheld)");
    }

    const bundle = {
      app: "pharma",
      format: 1,
      generated_at: new Date().toISOString(),
      generated_by: { id: user.id, name: user.name, role: user.role },
      note: "A copy of the shop's own rows. No password, PIN or session is in this file.",
      counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])),
      truncated,
      tables,
    };

    const body = JSON.stringify(bundle);
    await audit({
      user,
      action: "data.backup",
      entity: "settings",
      summary: `backup ${Object.values(bundle.counts).reduce((a, b) => a + b, 0)} rows in ${Object.keys(tables).length} tables`,
      ip: clientIp(req),
    });

    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    return new Response(body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="pharma-backup-${stamp}.json"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
