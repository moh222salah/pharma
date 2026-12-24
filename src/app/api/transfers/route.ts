import { randomUUID } from "node:crypto";
import { q, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "transfers.create");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || (user.role === "owner" ? null : user.branch_id);
    const transfers = await q(
      `select t.id, t.number, t.status, t.notes, t.sent_at, t.received_at, t.discrepancy,
              fb.name_ar as from_ar, tb.name_ar as to_ar,
              (select count(*)::int from transfer_lines l where l.transfer_id = t.id) as lines,
              (select coalesce(sum(l.qty),0)::int from transfer_lines l where l.transfer_id = t.id) as qty
         from transfers t
         join branches fb on fb.id = t.from_branch
         join branches tb on tb.id = t.to_branch
        where ($1::uuid is null or t.from_branch = $1::uuid or t.to_branch = $1::uuid)
        order by t.sent_at desc limit 50`,
      [branchId],
    );
    return ok({ transfers });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "transfers.create");
    const body = await readJson(req);
    const fromBranch = str(body.from_branch, 64);
    const toBranch = str(body.to_branch, 64);
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!fromBranch || !toBranch || fromBranch === toBranch) return fail(400, "bad_branches");
    if (!lines.length) return fail(400, "empty_transfer");
    const batchIds = lines.map((line: any) => str(line.batch_id, 64));
    if (batchIds.some((batchId: string | null) => !batchId) || new Set(batchIds).size !== batchIds.length) return fail(400, "invalid_transfer_lines");
    if (lines.some((line: any) => !Number.isInteger(num(line.qty)) || num(line.qty) <= 0)) return fail(400, "invalid_transfer_qty");
    assertBranch(user, fromBranch);

    const result = await tx(async (c) => {
      const id = randomUUID();
      const number = `TR-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${id.slice(0, 4).toUpperCase()}`;
      await c.query(
        `insert into transfers (id, number, from_branch, to_branch, status, notes, sent_by)
         values ($1,$2,$3,$4,'sent',$5,$6)`,
        [id, number, fromBranch, toBranch, str(body.notes, 300), user.id],
      );

      for (const l of lines) {
        const qty = num(l.qty);
        const { rows } = await c.query(
          `select id, product_id, batch_no, expiry_date, qty_on_hand from batches
            where id = $1 and branch_id = $2 and expiry_date >= current_date for update`,
          [str(l.batch_id, 64), fromBranch],
        );
        const batch = rows[0];
        if (!batch) throw new HttpError(400, "batch_not_in_branch");
        if (Number(batch.qty_on_hand) < qty) throw new HttpError(400, "not_enough_stock");
        await c.query(`update batches set qty_on_hand = qty_on_hand - $2 where id = $1`, [batch.id, qty]);
        await c.query(
          `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
           values ($1,$2,$3,$4,'transfer_out','transfer',$5,$6)`,
          [fromBranch, batch.product_id, batch.id, -qty, id, user.id],
        );
        await c.query(
          `insert into transfer_lines (transfer_id, product_id, batch_no, expiry_date, qty)
           values ($1,$2,$3,$4,$5)`,
          [id, batch.product_id, batch.batch_no, batch.expiry_date, qty],
        );
      }
      return { id, number };
    });

    await audit({ user, action: "transfer.send", entity: "transfer", entityId: result.id, summary: result.number, ip: clientIp(req) });
    return ok({ ok: true, ...result });
  } catch (err) {
    return handleError(err);
  }
}
