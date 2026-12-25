import { q } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "reports.branch");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || (user.role === "owner" ? null : user.branch_id);
    if (branchId) assertBranch(user, branchId);
    const from = url.searchParams.get("from") || new Date().toISOString().slice(0, 10);
    const to = url.searchParams.get("to") || from;

    const byBranch = await q(
      `select b.id, b.name_ar, b.name_en,
              coalesce(sum(s.total) filter (where s.status <> 'void'),0)::text as total,
              count(s.id) filter (where s.status <> 'void')::int as receipts,
              coalesce(sum(r.total),0)::text as refunds
         from branches b
         left join sales s on s.branch_id = b.id and (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date
         left join returns r on r.branch_id = b.id and (r.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date
        where ($3::uuid is null or b.id = $3::uuid) and not b.is_test
        group by b.id order by b.code`,
      [from, to, branchId],
    );

    const byPayment = await q(
      `select sp.method, coalesce(sum(sp.amount),0)::text as amount, count(distinct s.id)::int as sales
         from sale_payments sp join sales s on s.id = sp.sale_id
        where (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date and s.status <> 'void'
          and ($3::uuid is null or s.branch_id = $3::uuid)
        group by sp.method order by amount desc`,
      [from, to, branchId],
    );

    const topProducts = await q(
      `select p.name_ar, p.name_en, sum(sl.qty)::int as qty, sum(sl.line_total)::text as total
         from sale_lines sl
         join sales s on s.id = sl.sale_id
         join products p on p.id = sl.product_id
        where (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date and s.status <> 'void'
          and ($3::uuid is null or s.branch_id = $3::uuid)
        group by p.id order by qty desc limit 10`,
      [from, to, branchId],
    );

    const shifts = await q(
      `select s.id, u.name as user_name, b.name_ar as branch_ar, s.opened_at, s.closed_at,
              s.opening_cash::text, s.counted_cash::text, s.expected_cash::text, s.variance::text, s.status,
              (select array_agg(sa.receipt_no order by sa.created_at, sa.id) from sales sa where sa.shift_id = s.id and sa.status <> 'void' and sa.receipt_no is not null) as receipt_numbers
         from shifts s join users u on u.id = s.user_id join branches b on b.id = s.branch_id and not b.is_test
        where s.opened_at::date between $1::date and $2::date
          and ($3::uuid is null or s.branch_id = $3::uuid)
        order by s.opened_at desc limit 50`,
      [from, to, branchId],
    );

    const expiry = await q(
      `select p.name_ar, p.name_en, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date,
              b.qty_on_hand, br.name_ar as branch_ar, (b.expiry_date - (now() at time zone 'Africa/Cairo')::date) as days_left
         from batches b join products p on p.id = b.product_id join branches br on br.id = b.branch_id and not br.is_test
        where b.qty_on_hand > 0 and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 180
          and ($1::uuid is null or b.branch_id = $1::uuid)
        order by b.expiry_date asc limit 100`,
      [branchId],
    );

    const conflicts = await q(
      `select id, client_id, kind, detail, created_at from sync_conflicts
        where ($1::uuid is null or branch_id = $1::uuid)
        order by created_at desc limit 50`,
      [branchId],
    );

    return ok({ from, to, byBranch, byPayment, topProducts, shifts, expiry, conflicts });
  } catch (err) {
    return handleError(err);
  }
}
