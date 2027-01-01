import { randomUUID } from "node:crypto";
import { one, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";
import { appendPoints, loyaltySettings } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "returns.create");
    const body = await readJson(req);
    const clientId = str(body.client_id, 120);
    let saleId = str(body.sale_id, 64);
    if (!saleId) {
      const byClient = await one<{ id: string }>(`select id from sales where client_id = $1`, [str(body.sale_client_id, 120)]);
      saleId = byClient?.id ?? null;
    }
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!clientId || !lines.length) return fail(400, "missing_fields");
    // The sale a return points at may still be on its way from the same device. That is not a
    // bad request, it is an order that has not landed yet, and the queue retries it.
    if (!saleId) return fail(409, "sale_not_found_yet");

    const dup = await one<{ id: string }>(`select id from returns where client_id = $1`, [clientId]);
    if (dup) return ok({ ok: true, duplicate: true, return_id: dup.id });

    const sale = await one<{ id: string; branch_id: string; status: string }>(
      `select id, branch_id, status from sales where id = $1`, [saleId],
    );
    if (!sale) return fail(404, "sale_not_found");
    assertBranch(user, sale.branch_id);

    const result = await tx(async (c) => {
      const returnId = randomUUID();
      let total = 0;
      const rows: { lineId: string; productId: string; batchId: string | null; qty: number; price: number; amount: number }[] = [];

      for (const l of lines) {
        const qty = Math.round(num(l.qty));
        if (qty <= 0) continue;
        const { rows: lineRows } = await c.query(
          `select sl.id, sl.product_id, sl.batch_id, sl.qty, sl.refunded_qty, sl.unit_price::text,
                  coalesce(sl.net_total, sl.line_total)::text as net_total, sl.name_snapshot
             from sale_lines sl
            where sl.sale_id = $2
              and (($1::uuid is not null and sl.id = $1::uuid) or ($1::uuid is null and sl.product_id = $3::uuid))
            order by sl.id limit 1 for update`,
          [str(l.sale_line_id, 64), saleId, str(l.product_id, 64)],
        );
        const line = lineRows[0];
        if (!line) continue;
        const remaining = Number(line.qty) - Number(line.refunded_qty);
        const take = Math.min(qty, remaining);
        if (take <= 0) continue;
        // The customer paid the line net of its share of the invoice discount.
        const netTotal = Number(line.net_total ?? Number(line.unit_price) * Number(line.qty));
        const perUnit = Number(line.qty) > 0 ? netTotal / Number(line.qty) : 0;
        const amount = round2(perUnit * take);
        total += amount;
        rows.push({ lineId: line.id, productId: line.product_id, batchId: line.batch_id, qty: take, price: round2(perUnit), amount });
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
          [returnId, r.lineId, r.productId, r.batchId, r.qty, r.price, r.amount],
        );
        await c.query(`update sale_lines set refunded_qty = refunded_qty + $2 where id = $1`, [r.lineId, r.qty]);
        // A line that was covered by several batches goes back to the batches it came from, in the
        // order the sale took them, so stock and expiry stay true after a partial return.
        const { rows: allocs } = await c.query(
          `select b.id, b.qty_on_hand, slb.quantity
             from sale_line_batches slb join batches b on b.id = slb.batch_id
            where slb.sale_line_id = $1 order by b.expiry_date asc, b.id`,
          [r.lineId],
        );
        let left = r.qty;
        for (const a of allocs) {
          if (left <= 0) break;
          const take = Math.min(left, Number(a.quantity));
          await c.query(`update batches set qty_on_hand = qty_on_hand + $2 where id = $1`, [a.id, take]);
          await c.query(
            `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
             values ($1,$2,$3,$4,'return','return',$5,$6)`,
            [sale.branch_id, r.productId, a.id, take, returnId, user.id],
          );
          left -= take;
        }
        if (left > 0) {
          // No allocation on file (a line sold before allocations were recorded): the old path.
          if (r.batchId) await c.query(`update batches set qty_on_hand = qty_on_hand + $2 where id = $1`, [r.batchId, left]);
          await c.query(
            `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
             values ($1,$2,$3,$4,'return','return',$5,$6)`,
            [sale.branch_id, r.productId, r.batchId, left, returnId, user.id],
          );
        }
      }

      const { rows: agg } = await c.query(
        `select coalesce(sum(refunded_qty),0)::int as refunded, coalesce(sum(qty),0)::int as sold
           from sale_lines where sale_id = $1`,
        [saleId],
      );
      const fully = agg[0].refunded >= agg[0].sold;
      await c.query(`update sales set status = $2 where id = $1`, [saleId, fully ? "refunded" : "partially_refunded"]);

      // Goods bought on account come off the account, in the share of the invoice that was on it.
      const { rows: debt } = await c.query(
        `select customer_id, least(1, on_credit / nullif(total, 0)) as share from sales where id = $1 and on_credit > 0`,
        [saleId],
      );
      const offAccount = debt[0]?.customer_id ? round2(total * Number(debt[0].share)) : 0;
      if (offAccount > 0) {
        await c.query(
          `insert into customer_ledger (customer_id, kind, amount, sale_id, created_by) values ($1,'return',$2,$3,$4)`,
          [debt[0].customer_id, offAccount, saleId, user.id],
        );
      }

      // The points a returned line earned go back with it, keyed by the return so a retried return
      // cannot reverse twice.
      const saleCustomer = await c.query(`select customer_id, tax_total::text, discount::text from sales where id = $1`, [saleId]);
      const cust = saleCustomer.rows[0]?.customer_id;
      if (cust) {
        const settings = await loyaltySettings();
        const earnedBack = settings.earn_per_point_egp > 0 ? Math.floor(total / settings.earn_per_point_egp) : 0;
        if (earnedBack > 0) {
          await appendPoints(c, { customerId: cust, saleId, delta: -earnedBack, reason: "return",
            idempotencyKey: `return:${returnId}:reverse`, createdBy: user.id });
        }
      }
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
