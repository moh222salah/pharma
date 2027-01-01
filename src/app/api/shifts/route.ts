import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

async function cashTotals(shiftId: string) {
  const movements = await one<{ expenses: string; deposits: string }>(
    `select coalesce(sum(amount) filter (where kind = 'expense'),0)::text as expenses,
            coalesce(sum(amount) filter (where kind = 'deposit'),0)::text as deposits
       from cash_movements where shift_id = $1`,
    [shiftId],
  );
  const row = await one<{ cash_sales: string; cash_refunds: string }>(
    `select
       coalesce((select sum(sp.amount) from sale_payments sp
                  join sales s on s.id = sp.sale_id
                 where s.shift_id = $1 and sp.method = 'cash' and s.status <> 'void'), 0)::text as cash_sales,
       coalesce((select sum(r.total * least(1, coalesce(
                  (select sum(p.amount) from sale_payments p where p.sale_id = rs.id and p.method = 'cash')
                  / nullif(rs.total, 0), 0)))
                  from returns r
                  join sales rs on rs.id = r.sale_id
                  join shifts sh on sh.id = $1 and r.user_id = sh.user_id and r.branch_id = sh.branch_id
                 where r.voided_at is null and r.created_at >= sh.opened_at
                   and r.created_at <= coalesce(sh.closed_at, now())), 0)::numeric(12,2)::text as cash_refunds`,
    [shiftId],
  );
  return {
    cashSales: Number(row?.cash_sales ?? 0),
    cashRefunds: Number(row?.cash_refunds ?? 0),
    expenses: Number(movements?.expenses ?? 0),
    deposits: Number(movements?.deposits ?? 0),
  };
}

export async function GET() {
  try {
    const user = await requireUser();
    const current = await one(
      `select s.id, s.branch_id, s.opening_cash::text, s.opened_at, b.name_ar as branch_ar, b.name_en as branch_en
         from shifts s join branches b on b.id = s.branch_id
        where s.user_id = $1 and s.status = 'open'`,
      [user.id],
    );
    let summary = null;
    if (current) {
      const totals = await cashTotals((current as any).id);
      const sales = await one<{ total: string; count: string }>(
        `select coalesce(sum(total),0)::text as total, count(*)::text as count
           from sales where shift_id = $1 and status <> 'void'`,
        [(current as any).id],
      );
      summary = {
        ...totals,
        salesTotal: Number(sales?.total ?? 0),
        salesCount: Number(sales?.count ?? 0),
        expectedCash: round2(Number((current as any).opening_cash) + totals.cashSales + totals.deposits - totals.expenses - totals.cashRefunds),
      };
    }
    const history = await q(
      `select s.id, s.opening_cash::text, s.counted_cash::text, s.expected_cash::text, s.variance::text,
              s.opened_at, s.closed_at, s.status, u.name as user_name, b.name_ar as branch_ar
         from shifts s join users u on u.id = s.user_id join branches b on b.id = s.branch_id
        where ($1::uuid is null or s.branch_id = $1::uuid)
        order by s.opened_at desc limit 40`,
      [user.role === "owner" ? null : user.branch_id],
    );
    return ok({ current, summary, history });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    const body = await readJson(req);
    const action = str(body.action, 20);

    if (action === "open") {
      const branchId = str(body.branch_id, 64) ?? user.branch_id;
      if (!branchId) return fail(400, "missing_branch");
      assertBranch(user, branchId);
      const open = await one(`select id from shifts where user_id = $1 and status = 'open'`, [user.id]);
      if (open) return ok({ ok: true, shift_id: (open as any).id, already_open: true });
      const id = randomUUID();
      await q(
        `insert into shifts (id, branch_id, user_id, opening_cash) values ($1,$2,$3,$4)`,
        [id, branchId, user.id, num(body.opening_cash)],
      );
      await audit({ user, action: "shift.open", entity: "shift", entityId: id, summary: `opening cash ${num(body.opening_cash)}`, ip: clientIp(req) });
      return ok({ ok: true, shift_id: id });
    }

    if (action === "close") {
      const shift = await one<{ id: string; branch_id: string; opening_cash: string }>(
        `select id, branch_id, opening_cash::text from shifts where user_id = $1 and status = 'open'`,
        [user.id],
      );
      if (!shift) return fail(400, "no_open_shift");
      const totals = await cashTotals(shift.id);
      const expected = round2(Number(shift.opening_cash) + totals.cashSales + totals.deposits - totals.expenses - totals.cashRefunds);
      const counted = round2(num(body.counted_cash));
      await tx(async (c) => {
        await c.query(
          `update shifts set status = 'closed', closed_at = now(), counted_cash = $2,
                  expected_cash = $3, variance = $4, notes = $5 where id = $1`,
          [shift.id, counted, expected, round2(counted - expected), str(body.notes, 400)],
        );
      });
      await audit({ user, action: "shift.close", entity: "shift", entityId: shift.id, summary: `counted ${counted} expected ${expected}`, ip: clientIp(req) });
      return ok({ ok: true, expected, counted, variance: round2(counted - expected) });
    }

    // A shift closed by mistake, or by a test, is marked void with its reason and kept in the
    // record. Deleting it would hide a drawer that was counted; marking it says what happened.
    if (action === "void") {
      assertCan(user, "reports.all");
      const id = str(body.shift_id, 64);
      const reason = str(body.reason, 400);
      if (!id) return fail(400, "missing_shift");
      if (!reason) return fail(400, "missing_reason");
      const shift = await one<{ id: string; voided_at: string | null }>(
        `select id, voided_at::text from shifts where id = $1`, [id],
      );
      if (!shift) return fail(404, "not_found");
      if (shift.voided_at) return fail(409, "already_void");
      await tx(async (c) => {
        await c.query(`update shifts set voided_at = now(), void_reason = $2 where id = $1`, [id, reason]);
      });
      await audit({ user, action: "shift.void", entity: "shift", entityId: id, summary: reason, ip: clientIp(req) });
      return ok({ ok: true });
    }

    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
