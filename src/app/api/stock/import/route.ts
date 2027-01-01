import { tx } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

type Row = { barcode?: string; product?: string; batch_no?: string; quantity?: string; cost?: string; expiry?: string };
type Checked = { row: number; ok: boolean; error?: string; product_id?: string; barcode: string; name: string; batch_no: string; qty: number; cost: number | null; expiry: string | null };

/** Opening stock by file: one row per batch. A dry run reports every row's problem before anything
    is written, and the commit writes exactly the rows the dry run accepted. */
export async function POST(req: Request) {
  try {
    const user = await requireEditor();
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
      // Three statements for the whole file, not three per row.
      const hits = await c.query(
        `select r.row, (select p.id from products p
                         where (r.barcode <> '' and p.barcode = r.barcode)
                            or (r.name <> '' and (p.name_ar = r.name or p.name_en = r.name or p.sku = r.name)) limit 1) as id
           from jsonb_to_recordset($1::jsonb) as r(row int, barcode text, name text)`,
        [JSON.stringify(checked.filter((r) => r.ok))]);
      const byRow = new Map<number, string | null>(hits.rows.map((h: any) => [h.row, h.id]));
      for (const row of checked) {
        if (!row.ok) continue;
        const id = byRow.get(row.row);
        if (!id) { row.ok = false; row.error = "unknown_product"; continue; }
        row.product_id = id;
      }
      if (dry) return { accepted: checked.filter((r) => r.ok).length, rejected: checked.filter((r) => !r.ok).length };
      const good = checked.filter((r) => r.ok).map((r) => ({ ...r, batch_no: r.batch_no || `IMP-${r.row}` }));
      const key = (r: { product_id?: string | null; batch_no: string; expiry: string | null }) => `${r.product_id}|${r.batch_no}|${r.expiry ?? ""}`;
      // One statement cannot touch a batch twice; the file's last row for it wins, as before.
      const unique = [...new Map(good.map((r) => [key(r), r])).values()];
      const { rows: made } = await c.query(
        `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier, opening_stock, import_ref)
         select r.product_id, $2, r.batch_no, r.expiry, r.qty, r.cost, 'IMPORT', true, $3
           from jsonb_to_recordset($1::jsonb) as r(product_id uuid, batch_no text, expiry date, qty int, cost numeric)
         on conflict (branch_id, product_id, batch_no, expiry_date) do update set qty_on_hand = excluded.qty_on_hand
         returning id, product_id, batch_no, to_char(expiry_date,'YYYY-MM-DD') as expiry`,
        [JSON.stringify(unique), branchId, `import-${Date.now()}`]);
      const batchId = new Map<string, string>(made.map((b: any) => [key(b), b.id]));
      await c.query(
        `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, created_by)
         select $1, r.product_id, r.batch_id, r.qty, 'receive', 'import', $2
           from jsonb_to_recordset($3::jsonb) as r(product_id uuid, batch_id uuid, qty int)`,
        [branchId, user.id, JSON.stringify(good.map((r) => ({ product_id: r.product_id, batch_id: batchId.get(key(r)), qty: r.qty })))]);
      return { accepted: good.length, rejected: checked.filter((r) => !r.ok).length };
    });
    if (!dry) await audit({ user, action: "stock.import", entity: "branch", entityId: branchId,
      summary: `${found.accepted} rows written, ${found.rejected} rejected`, ip: clientIp(req) });
    return ok({ dry, ...found, rows: checked.map(({ product_id, ...rest }) => rest) });
  } catch (err) { return handleError(err); }
}
