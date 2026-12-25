import { q, one, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    assertCan(user, "purchases.manage");
    const { id } = await ctx.params;
    const purchase = await one<any>(
      `select p.*, s.name as supplier, b.name_ar as branch_ar
         from purchases p left join suppliers s on s.id = p.supplier_id join branches b on b.id = p.branch_id
        where p.id = $1`,
      [id],
    );
    if (!purchase) return fail(404, "not_found");
    if (user.role !== "owner" && user.branch_id !== purchase.branch_id) return fail(403, "branch_forbidden");
    const lines = await q(
      `select l.id, l.product_id, l.qty_ordered, l.qty_received, l.cost::text,
              p.name_ar, p.name_en, p.sku
         from purchase_lines l join products p on p.id = l.product_id
        where l.purchase_id = $1 order by p.name_ar`,
      [id],
    );
    return ok({ purchase, lines });
  } catch (err) {
    return handleError(err);
  }
}

/** Receive against the order: each received line produces a batch and a stock movement. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    assertCan(user, "purchases.manage");
    const { id } = await ctx.params;
    const body = await readJson(req);
    const purchase = await one<any>(`select * from purchases where id = $1`, [id]);
    if (!purchase) return fail(404, "not_found");
    assertBranch(user, purchase.branch_id);
    if (purchase.status === "received" || purchase.status === "cancelled") return fail(409, "closed");

    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!lines.length) return fail(400, "missing_lines");

    const lineIds = lines.map((line: any) => str(line.line_id, 64));
    if (lineIds.some((lineId: string | null) => !lineId) || new Set(lineIds).size !== lineIds.length) return fail(400, "invalid_purchase_lines");
    if (lines.some((line: any) => !Number.isInteger(num(line.qty)) || num(line.qty) <= 0)) return fail(400, "invalid_received_qty");

    await tx(async (c) => {
      const { rows: lockedPurchase } = await c.query(`select status from purchases where id = $1 for update`, [id]);
      if (!lockedPurchase.length || ["received", "cancelled"].includes(lockedPurchase[0].status)) throw new HttpError(409, "closed");
      for (const l of lines) {
        const qty = num(l.qty);
        const batchNo = str(l.batch_no, 60);
        const expiry = str(l.expiry_date, 10);
        if (!batchNo || !expiry || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) throw new HttpError(400, "batch_and_expiry_required");

        const { rows: lineRows } = await c.query(
          `select * from purchase_lines where id = $1 and purchase_id = $2 for update`,
          [str(l.line_id, 64), id],
        );
        const line = lineRows[0];
        if (!line) throw new HttpError(400, "invalid_purchase_line");
        const remaining = Number(line.qty_ordered) - Number(line.qty_received);
        if (qty > remaining) throw new HttpError(409, "received_qty_exceeds_order");

        const { rows: created } = await c.query(
          `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
           values ($1,$2,$3,$4,$5,$6,$7)
           on conflict (product_id, branch_id, batch_no, expiry_date)
           do update set qty_on_hand = batches.qty_on_hand + excluded.qty_on_hand,
                         cost = coalesce(excluded.cost, batches.cost)
           returning id`,
          [
            line.product_id, purchase.branch_id, batchNo, expiry, qty,
            l.cost === undefined ? line.cost : num(l.cost),
            str(body.supplier_name, 120),
          ],
        );
        const batchId = created[0].id;
        await c.query(
          `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
           values ($1,$2,$3,$4,'receive','purchase',$5,$6)`,
          [purchase.branch_id, line.product_id, batchId, qty, id, user.id],
        );
        await c.query(
          `update purchase_lines set qty_received = qty_received + $2, batch_no = $3, expiry_date = $4 where id = $1`,
          [line.id, qty, batchNo, expiry],
        );
      }

      const { rows: agg } = await c.query(
        `select coalesce(sum(qty_ordered),0)::int as ordered, coalesce(sum(qty_received),0)::int as received
           from purchase_lines where purchase_id = $1`,
        [id],
      );
      const status = agg[0].received >= agg[0].ordered ? "received" : agg[0].received > 0 ? "partial" : "ordered";
      await c.query(
        `update purchases set status = $2, received_at = case when $2 = 'received' then now() else received_at end,
                invoice_no = coalesce($3, invoice_no) where id = $1`,
        [id, status, str(body.invoice_no, 60)],
      );
    });

    await audit({ user, action: "purchase.receive", entity: "purchase", entityId: id, summary: purchase.number, ip: clientIp(req) });
    return ok({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "batch_and_expiry_required") return fail(400, "batch_and_expiry_required");
    return handleError(err);
  }
}
