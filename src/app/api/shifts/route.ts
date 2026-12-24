import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

async function cashTotals(shiftId: string) {
  const row = await one<{ cash_sales: string; cash_refunds: string }>(
    `select
       coalesce((select sum(sp.amount) from sale_payments sp
                  join sales s on s.id = sp.sale_id
                 where s.shift_id = $1 and sp.method = 'cash' and s.status <> 'void'), 0)::text as cash_sales,
       coalesce((select sum(r.total) from returns r join shifts sh on sh.id = $1
                  where r.branch_id = sh.branch_id and r.user_id = sh.user_id
                    and r.created_at >= sh.opened_at
                    and r.created_at <= coalesce(sh.closed_at, now())), 0)::text as cash_refunds`,
    [shiftId],
  );
  return { cashSales: Number(row?.cash_sales ?? 0), cashRefunds: Number(row?.cash_refunds ?? 0) };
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
        expectedCash: round2(Number((current as any).opening_cash) + totals.cashSales - totals.cashRefunds),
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
    const user = await requireUser();
    assertCan(user, "shifts.own");
    const body = await readJson(req);
    const action = str(body.action, 20);

    if (action === "open") {
      const branchId = str(body.branch_id, 64) ?? user.branch_id;
      const openingCash = Number(body.opening_cash ?? 0);
      if (!branchId) return fail(400, "missing_branch");
      if (!Number.isFinite(openingCash) || openingCash < 0) return fail(400, "invalid_opening_cash");
      assertBranch(user, branchId);
      const open = await one(`select id from shifts where user_id = $1 and status = 'open'`, [user.id]);
      if (open) return ok({ ok: true, shift_id: (open as any).id, already_open: true });
      const id = randomUUID();
      await q(
        `insert into shifts (id, branch_id, user_id, opening_cash) values ($1,$2,$3,$4)`,
        [id, branchId, user.id, round2(openingCash)],
      );
      await audit({ user, action: "shift.open", entity: "shift", entityId: id, summary: `opening cash ${num(body.opening_cash)}`, ip: clientIp(req) });
      return ok({ ok: true, shift_id: id });
    }

    if (action === "close") {
      const countedRaw = Number(body.counted_cash);
      if (!Number.isFinite(countedRaw) || countedRaw < 0) return fail(400, "invalid_counted_cash");
      const counted = round2(countedRaw);
      const closed = await tx(async (c) => {
        const { rows: shiftRows } = await c.query(
          `select id, branch_id, opening_cash::text from shifts where user_id = $1 and status = 'open' for update`,
          [user.id],
        );
        const shift = shiftRows[0];
        if (!shift) throw new HttpError(409, "no_open_shift");
        const { rows: totalsRows } = await c.query(
          `select
             coalesce((select sum(sp.amount) from sale_payments sp join sales s on s.id = sp.sale_id
                        where s.shift_id = $1 and sp.method = 'cash' and s.status <> 'void'), 0)::text as cash_sales,
             coalesce((select sum(r.total) from returns r
                        where r.branch_id = $2 and r.user_id = $3 and r.created_at >=
                          (select opened_at from shifts where id = $1)), 0)::text as cash_refunds`,
          [shift.id, shift.branch_id, user.id],
        );
        const expected = round2(Number(shift.opening_cash) + Number(totalsRows[0].cash_sales) - Number(totalsRows[0].cash_refunds));
        const variance = round2(counted - expected);
        await c.query(
          `update shifts set status = 'closed', closed_at = now(), counted_cash = $2,
                  expected_cash = $3, variance = $4, notes = $5 where id = $1`,
          [shift.id, counted, expected, variance, str(body.notes, 400)],
        );
        return { id: shift.id, expected, variance };
      });
      await audit({ user, action: "shift.close", entity: "shift", entityId: closed.id, summary: `counted ${counted} expected ${closed.expected}`, ip: clientIp(req) });
      return ok({ ok: true, expected: closed.expected, counted, variance: closed.variance });
    }

    return fail(400, "unknown_action");
  } catch (err) {
    return handleError(err);
  }
}
