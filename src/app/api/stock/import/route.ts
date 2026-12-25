import { tx } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

type Row = { barcode?: string; product?: string; batch_no?: string; quantity?: string; cost?: string; expiry?: string };
type Checked = { row: number; ok: boolean; error?: string; product_id?: string; barcode: string; name: string; batch_no: string; qty: number; cost: number | null; expiry: string | null };

/** Opening stock by file: one row per batch. A dry run reports every row's problem before anything
    is written, and the commit writes exactly the rows the dry run accepted. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "settings.manage");
    const body = await readJson(req);
    const rows: Row[] = Array.isArray(body.rows) ? body.rows : [];
    const dry = body.commit !== true;
    const branchId = user.role === "owner" ? user.active_branch_id ?? user.branch_id : user.branch_id;
    if (!branchId) return fail(400, "no_branch");
    if (!rows.length) return fail(400, "empty_file");

    const checked: Checked[] = [];
    for (const [i, r] of rows.entries()) {
      const barcode = str(r.barcode, 60) ?? "";
      const name = str(r.product, 160) ?? "";
      const batchNo = (str(r.batch_no, 60) ?? "").trim();
      const qty = Math.floor(Number(r.quantity ?? 0));
      const cost = r.cost === undefined || r.cost === "" ? null : Number(r.cost);
      const expiry = (str(r.expiry, 20) ?? "").trim();
      const row: Checked = { row: i + 2, ok: true, barcode, name, batch_no: batchNo, qty, cost, expiry: expiry || null };
      if (!barcode && !name) { row.ok = false; row.error = "no_product"; }
      if (row.ok && !(qty > 0)) { row.ok = false; row.error = "bad_quantity"; }
      if (row.ok && cost !== null && !(cost >= 0)) { row.ok = false; row.error = "bad_cost"; }
      if (row.ok && expiry && !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) { row.ok = false; row.error = "bad_date"; }
      checked.push(row);
    }
    const found = await tx(async (c) => {
      for (const row of checked) {
        if (!row.ok) continue;
        const hit = await c.query(
          `select id from products where ($1 <> '' and barcode = $1) or ($2 <> '' and (name_ar = $2 or name_en = $2 or sku = $2)) limit 1`,
          [row.barcode, row.name]);
        if (!hit.rows.length) { row.ok = false; row.error = "unknown_product"; continue; }
        row.product_id = hit.rows[0].id;
      }
      if (dry) return { accepted: checked.filter((r) => r.ok).length, rejected: checked.filter((r) => !r.ok).length };
      let written = 0;
      for (const row of checked.filter((r) => r.ok)) {
        const { rows: b } = await c.query(
          `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier, opening_stock, import_ref)
           values ($1,$2,$3,$4,$5,$6,'IMPORT',true,$7)
           on conflict (branch_id, product_id, batch_no, expiry_date) do update set qty_on_hand = excluded.qty_on_hand
           returning id`,
          [row.product_id, branchId, row.batch_no || `IMP-${row.row}`, row.expiry, row.qty, row.cost, `import-${Date.now()}`]);
        await c.query(
          `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, created_by)
           values ($1,$2,$3,$4,'receive','import',$5)`, [branchId, row.product_id, b[0].id, row.qty, user.id]);
        written++;
      }
      return { accepted: written, rejected: checked.filter((r) => !r.ok).length };
    });
    if (!dry) await audit({ user, action: "stock.import", entity: "branch", entityId: branchId,
      summary: `${found.accepted} rows written, ${found.rejected} rejected`, ip: clientIp(req) });
    return ok({ dry, ...found, rows: checked.map(({ product_id, ...rest }) => rest) });
  } catch (err) { return handleError(err); }
}
