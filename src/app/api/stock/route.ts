import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    if (user.role !== "owner" && !branchId) return fail(403, "branch_forbidden");
    if (branchId) assertBranch(user, branchId);
    const rows = await q(
      `select b.id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand,
              b.cost::text, b.supplier, b.received_at,
              p.id as product_id, p.name_ar, p.name_en, p.sku, p.min_stock,
              br.id as branch_id, br.name_ar as branch_ar, br.name_en as branch_en,
              (b.expiry_date - current_date) as days_left
         from batches b
         join products p on p.id = b.product_id
         join branches br on br.id = b.branch_id
        where ($1::uuid is null or b.branch_id = $1::uuid)
        order by b.expiry_date asc limit 500`,
      [branchId ?? null],
    );
    const totals = await q(
      `select br.id, br.name_ar, br.name_en,
              coalesce(sum(b.qty_on_hand * coalesce(b.cost,0)),0)::text as stock_value,
              coalesce(sum(b.qty_on_hand),0)::int as units,
              count(*) filter (where b.qty_on_hand > 0 and b.expiry_date <= current_date + 90)::int as near_expiry
         from branches br left join batches b on b.branch_id = br.id
        where ($1::uuid is null or br.id = $1::uuid)
        group by br.id order by br.code`,
      [branchId ?? null],
    );
    return ok({ batches: rows, totals });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "stock.receive");
    const body = await readJson(req);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    const productId = str(body.product_id, 64);
    const batchNo = str(body.batch_no, 60);
    const expiry = str(body.expiry_date, 10);
    const qty = num(body.qty);
    const cost = body.cost === undefined || body.cost === null || body.cost === "" ? null : Number(body.cost);
    if (!branchId || !productId || !batchNo || !expiry) return fail(400, "missing_fields");
    if (!Number.isInteger(qty) || qty <= 0) return fail(400, "invalid_quantity");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || (cost !== null && (!Number.isFinite(cost) || cost < 0))) return fail(400, "invalid_batch_details");
    assertBranch(user, branchId);

    const id = await tx(async (c) => {
      const { rows: products } = await c.query(`select id from products where id = $1 and active`, [productId]);
      if (!products.length) throw new HttpError(409, "product_unavailable");
      const { rows } = await c.query(
        `insert into batches (id, product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
         values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (product_id, branch_id, batch_no, expiry_date)
         do update set qty_on_hand = batches.qty_on_hand + excluded.qty_on_hand,
                       cost = coalesce(excluded.cost, batches.cost),
                       supplier = coalesce(excluded.supplier, batches.supplier)
         returning id`,
        [randomUUID(), productId, branchId, batchNo, expiry, qty, cost, str(body.supplier, 120)],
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
