import { q, one, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    assertCan(user, "transfers.create");
    const { id } = await ctx.params;
    const transfer = await one<any>(
      `select t.*, fb.name_ar as from_ar, tb.name_ar as to_ar
         from transfers t join branches fb on fb.id = t.from_branch join branches tb on tb.id = t.to_branch
        where t.id = $1`,
      [id],
    );
    if (!transfer) return fail(404, "not_found");
    if (user.role !== "owner" && user.branch_id !== transfer.from_branch && user.branch_id !== transfer.to_branch) {
      return fail(403, "branch_forbidden");
    }
    const lines = await q(
      `select l.id, l.qty, l.received_qty, l.batch_no, to_char(l.expiry_date,'YYYY-MM-DD') as expiry_date,
              p.name_ar, p.name_en, p.sku
         from transfer_lines l join products p on p.id = l.product_id
        where l.transfer_id = $1 order by p.name_ar`,
      [id],
    );
    return ok({ transfer, lines });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = await readJson(req);
    const action = str(body.action, 20);
    const transfer = await one<any>(`select * from transfers where id = $1`, [id]);
    if (!transfer) return fail(404, "not_found");

    if (action === "receive") {
      assertCan(user, "transfers.receive");
      assertBranch(user, transfer.to_branch);
      if (transfer.status !== "sent") return fail(409, "not_sent");
      const received = Array.isArray(body.lines) ? body.lines : [];

      const lineIds = received.map((line: any) => str(line.line_id, 64));
      if (lineIds.some((lineId: string | null) => !lineId) || new Set(lineIds).size !== lineIds.length) return fail(400, "invalid_transfer_lines");
      await tx(async (c) => {
        const { rows: locked } = await c.query(`select status from transfers where id = $1 for update`, [id]);
        if (!locked.length || locked[0].status !== "sent") throw new HttpError(409, "not_sent");
        const discrepancy: string[] = [];
        const { rows: lineRows } = await c.query(`select * from transfer_lines where transfer_id = $1 for update`, [id]);
        const knownIds = new Set(lineRows.map((line: any) => line.id));
        if (lineIds.some((lineId: string | null) => !knownIds.has(lineId))) throw new HttpError(400, "invalid_transfer_line");
        for (const line of lineRows) {
          const input = received.find((r: any) => r.line_id === line.id);
          const qty = input ? num(input.qty) : Number(line.qty);
          if (!Number.isInteger(qty) || qty < 0 || qty > Number(line.qty)) throw new HttpError(400, "invalid_received_qty");
          await c.query(`update transfer_lines set received_qty = $2 where id = $1`, [line.id, qty]);
          if (qty !== Number(line.qty)) discrepancy.push(`${line.batch_no}: sent ${line.qty}, received ${qty}`);
          if (qty <= 0) continue;

          const { rows: existing } = await c.query(
            `select id from batches where product_id = $1 and branch_id = $2 and batch_no = $3 and expiry_date = $4`,
            [line.product_id, transfer.to_branch, line.batch_no, line.expiry_date],
          );
          let batchId: string;
          if (existing.length) {
            batchId = existing[0].id;
            await c.query(`update batches set qty_on_hand = qty_on_hand + $2 where id = $1`, [batchId, qty]);
          } else {
            const { rows: created } = await c.query(
              `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand)
               values ($1,$2,$3,$4,$5) returning id`,
              [line.product_id, transfer.to_branch, line.batch_no, line.expiry_date, qty],
            );
            batchId = created[0].id;
          }
          await c.query(
            `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
             values ($1,$2,$3,$4,'transfer_in','transfer',$5,$6)`,
            [transfer.to_branch, line.product_id, batchId, qty, id, user.id],
          );
        }
        await c.query(
          `update transfers set status = 'received', received_by = $2, received_at = now(), discrepancy = $3 where id = $1`,
          [id, user.id, discrepancy.length ? discrepancy.join(" | ").slice(0, 500) : null],
        );
      });

      await audit({ user, action: "transfer.receive", entity: "transfer", entityId: id, summary: transfer.number, ip: clientIp(req) });
      return ok({ ok: true });
    }

    if (action === "cancel") {
      assertCan(user, "transfers.create");
      if (transfer.status !== "sent") return fail(409, "not_sent");
      assertBranch(user, transfer.from_branch);
      await tx(async (c) => {
        const { rows: locked } = await c.query(`select status from transfers where id = $1 for update`, [id]);
        if (!locked.length || locked[0].status !== "sent") throw new HttpError(409, "not_sent");
        const { rows: lineRows } = await c.query(`select * from transfer_lines where transfer_id = $1 for update`, [id]);
        for (const line of lineRows) {
          const { rows: b } = await c.query(
            `select id from batches where product_id = $1 and branch_id = $2 and batch_no = $3 and expiry_date = $4`,
            [line.product_id, transfer.from_branch, line.batch_no, line.expiry_date],
          );
          if (b.length) {
            await c.query(`update batches set qty_on_hand = qty_on_hand + $2 where id = $1`, [b[0].id, line.qty]);
            await c.query(
              `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by)
               values ($1,$2,$3,$4,'transfer_in','transfer_cancel',$5,$6)`,
              [transfer.from_branch, line.product_id, b[0].id, line.qty, id, user.id],
            );
          }
        }
        await c.query(`update transfers set status = 'cancelled' where id = $1`, [id]);
      });
      await audit({ user, action: "transfer.cancel", entity: "transfer", entityId: id, summary: transfer.number, ip: clientIp(req) });
      return ok({ ok: true });
    }

    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
