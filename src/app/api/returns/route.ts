import { randomUUID } from "node:crypto";
import { one, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "returns.create");
    const body = await readJson(req);
    const clientId = str(body.client_id, 120);
    const saleId = str(body.sale_id, 64);
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!clientId || !saleId || !lines.length) return fail(400, "missing_fields");
    const lineIds = lines.map((line: any) => str(line.sale_line_id, 64));
    if (lineIds.some((id: string | null) => !id) || new Set(lineIds).size !== lineIds.length) return fail(400, "invalid_return_lines");
    if (lines.some((line: any) => !Number.isInteger(num(line.qty)) || num(line.qty) <= 0)) return fail(400, "invalid_return_qty");

    const dup = await one<{ id: string }>(`select id from returns where client_id = $1`, [clientId]);
    if (dup) return ok({ ok: true, duplicate: true, return_id: dup.id });

    const sale = await one<{ id: string; branch_id: string; status: string }>(
      `select id, branch_id, status from sales where id = $1`, [saleId],
    );
    if (!sale) return fail(404, "sale_not_found");
    assertBranch(user, sale.branch_id);

    const result = await tx(async (c) => {
      const { rows: lockedSale } = await c.query(`select id from sales where id = $1 for update`, [saleId]);
      if (!lockedSale.length) throw new HttpError(404, "sale_not_found");
      const returnId = randomUUID();
      let total = 0;
      const rows: { lineId: string; productId: string; batchId: string | null; qty: number; price: number }[] = [];

      for (const l of lines) {
        const qty = num(l.qty);
        const { rows: lineRows } = await c.query(
          `select sl.id, sl.product_id, sl.batch_id, sl.qty, sl.refunded_qty, sl.unit_price::text, sl.name_snapshot
             from sale_lines sl where sl.id = $1 and sl.sale_id = $2 for update`,
          [l.sale_line_id, saleId],
        );
        const line = lineRows[0];
        if (!line) throw new HttpError(400, "invalid_return_line");
        const remaining = Number(line.qty) - Number(line.refunded_qty);
        if (qty > remaining) throw new HttpError(409, "return_qty_exceeds_remaining");
        const take = qty;
        const price = Number(line.unit_price);
        total += price * take;
        const { rows: allocations } = await c.query(
          "select sm.batch_id, (-sum(sm.qty))::int as sold_qty, b.expiry_date from stock_movements sm join batches b on b.id = sm.batch_id where sm.kind = 'sale' and sm.ref_type = 'sale' and sm.ref_id = $1 and sm.batch_id is not null group by sm.batch_id, b.expiry_date order by b.expiry_date asc, sm.batch_id asc",
          [line.id],
        );
        if (!allocations.length) {
          rows.push({ lineId: line.id, productId: line.product_id, batchId: line.batch_id, qty: take, price });
        } else {
          const { rows: returned } = await c.query(
            "select batch_id, coalesce(sum(qty), 0)::int as qty from return_lines where sale_line_id = $1 group by batch_id",
            [line.id],
          );
          const returnedByBatch = new Map(returned.map((item: any) => [item.batch_id, Number(item.qty)]));
          let left = take;
          for (const allocation of allocations) {
            if (left <= 0) break;
            const available = Number(allocation.sold_qty) - (returnedByBatch.get(allocation.batch_id) ?? 0);
            const batchQty = Math.min(left, Math.max(0, available));
            if (batchQty > 0) {
              rows.push({ lineId: line.id, productId: line.product_id, batchId: allocation.batch_id, qty: batchQty, price });
              left -= batchQty;
            }
          }
          if (left > 0) throw new HttpError(409, "return_allocation_unavailable");
        }
      }
      if (!rows.length) throw new Error("nothing_to_return");

      total = round2(total);
      await c.query(
        `insert into returns (id, client_id, sale_id, branch_id, user_id, total, reason, created_offline)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [returnId, clientId, saleId, sale.branch_id, user.id, total, str(body.reason, 300), !!body.created_offline],
      );

      for (const r of rows) {
        await c.query(
          `insert into return_lines (return_id, sale_line_id, product_id, batch_id, qty, unit_price, line_total)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [returnId, r.lineId, r.productId, r.batchId, r.qty, r.price, round2(r.price * r.qty)],
        );
        await c.query(`update sale_lines set refunded_qty = refunded_qty + $2 where id = $1`, [r.lineId, r.qty]);
        if (r.batchId) {
          await c.query(`update batches set qty_on_hand = qty_on_hand + $2 where id = $1`, [r.batchId, r.qty]);
        }
        await c.query(
          `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
           values ($1,$2,$3,$4,'return','return',$5,$6)`,
          [sale.branch_id, r.productId, r.batchId, r.qty, returnId, user.id],
        );
      }

      const { rows: agg } = await c.query(
        `select coalesce(sum(refunded_qty),0)::int as refunded, coalesce(sum(qty),0)::int as sold
           from sale_lines where sale_id = $1`,
        [saleId],
      );
      const fully = agg[0].refunded >= agg[0].sold;
      await c.query(`update sales set status = $2 where id = $1`, [saleId, fully ? "refunded" : "partially_refunded"]);
      return { returnId, total };
    });

    await audit({
      user, action: "return.create", entity: "return", entityId: result.returnId,
      summary: `refund ${result.total} EGP on sale ${saleId}`, ip: clientIp(req),
    });
    return ok({ ok: true, return_id: result.returnId, total: result.total });
  } catch (err) {
    if (err instanceof Error && err.message === "nothing_to_return") return fail(400, "nothing_to_return");
    return handleError(err);
  }
}

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "returns.create");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    if (branchId) assertBranch(user, branchId);
    const saleId = url.searchParams.get("sale_id");
    const { q } = await import("@/lib/db");
    const rows = await q(
      `select r.id, r.total::text, r.reason, r.created_at, u.name as user_name,
              s.id as sale_id, s.total::text as sale_total
         from returns r
         left join users u on u.id = r.user_id
         join sales s on s.id = r.sale_id
        where ($1::uuid is null or r.branch_id = $1::uuid)
          and ($2::uuid is null or r.sale_id = $2::uuid)
        order by r.created_at desc limit 100`,
      [branchId ?? null, saleId],
    );
    return ok({ returns: rows });
  } catch (err) {
    return handleError(err);
  }
}
