import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    // The shelf and its quantities are a stock figure: stock.view, not the right to read a product.
    assertCan(user, "stock.view");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    if (branchId && user.role !== "owner") assertBranch(user, branchId);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 500) || 500, 1), 5000);
    const rows = await q(
      `select b.id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand,
              b.cost::text, b.supplier, b.received_at,
              p.id as product_id, p.name_ar, p.name_en, p.sku, p.min_stock,
              br.id as branch_id, br.name_ar as branch_ar, br.name_en as branch_en,
              (b.expiry_date - (now() at time zone 'Africa/Cairo')::date) as days_left
         from batches b
         join products p on p.id = b.product_id
         join branches br on br.id = b.branch_id
        where ($1::uuid is null or b.branch_id = $1::uuid)
        order by b.expiry_date asc, b.id limit $2`,
      [branchId ?? null, limit],
    );
    // Stock on hand per product, summed in the database so a capped list can never
    // change the number a check or a screen shows.
    const onHand = await q(
      `select b.product_id, coalesce(sum(b.qty_on_hand),0)::int as qty_on_hand
         from batches b
        where ($1::uuid is null or b.branch_id = $1::uuid)
        group by b.product_id`,
      [branchId ?? null],
    );
    const totals = await q(
      `select br.id, br.name_ar, br.name_en,
              coalesce(sum(b.qty_on_hand * coalesce(b.cost,0)),0)::text as stock_value,
              coalesce(sum(b.qty_on_hand),0)::int as units,
              count(*) filter (where b.qty_on_hand > 0 and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90)::int as near_expiry
         from branches br left join batches b on b.branch_id = br.id
        where not br.is_test
        group by br.id order by br.code`,
    );
    return ok({ batches: rows, totals, on_hand: onHand, batch_limit: limit });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "stock.receive");
    const body = await readJson(req);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const productId = str(body.product_id, 64);
    const batchNo = str(body.batch_no, 60);
    const expiry = str(body.expiry_date, 10);
    const qty = Math.round(num(body.qty));
    if (!branchId || !productId || !batchNo || !expiry || qty <= 0) return fail(400, "missing_fields");
    assertBranch(user, branchId);

    const id = await tx(async (c) => {
      const { rows } = await c.query(
        `insert into batches (id, product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (product_id, branch_id, batch_no, expiry_date)
         do update set qty_on_hand = batches.qty_on_hand + excluded.qty_on_hand,
                       cost = coalesce(excluded.cost, batches.cost),
                       supplier = coalesce(excluded.supplier, batches.supplier)
         returning id`,
        [randomUUID(), productId, branchId, batchNo, expiry, qty, body.cost === undefined ? null : num(body.cost), str(body.supplier, 120)],
      );
      const batchId = rows[0].id as string;
      await c.query(
        `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
         values ($1,$2,$3,$4,'receive','receive',$5,$6)`,
        [branchId, productId, batchId, qty, batchId, user.id],
      );
      return batchId;
    });

    await audit({ user, action: "stock.receive", entity: "batch", entityId: id, summary: `${qty} units, batch ${batchNo}, expiry ${expiry}`, ip: clientIp(req) });
    return ok({ ok: true, batch_id: id });
  } catch (err) {
    return handleError(err);
  }
}
