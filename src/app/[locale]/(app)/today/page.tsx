import Link from "next/link";
import { q, one } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat, Empty } from "@/components/ui";
import { egp } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function TodayPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "pos.sell");
  const branchId = user.role === "owner" ? null : user.branch_id;

  const totals = await one<{ total: string; count: string; cash: string; card: string }>(
    `select coalesce(sum(s.total),0)::text as total, count(*)::text as count,
            coalesce(sum(pay.cash),0)::text as cash,
            coalesce(sum(pay.card),0)::text as card
       from sales s
       left join (
         select sale_id,
                sum(case when method='cash' then amount else 0 end) as cash,
                sum(case when method='card' then amount else 0 end) as card
           from sale_payments group by sale_id
       ) pay on pay.sale_id = s.id
      where s.created_at::date = current_date and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)`,
    [branchId],
  );

  const recent = await q(
    `select s.id, s.total::text, s.status, s.created_at, s.created_offline, u.name as cashier, b.name_ar as branch_ar
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
      order by s.created_at desc limit 8`,
    [branchId],
  );

  const nearExpiry = await q(
    `select p.name_ar, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, (b.expiry_date - current_date) as days_left
       from batches b join products p on p.id = b.product_id
      where b.qty_on_hand > 0 and b.expiry_date <= current_date + 90
        and ($1::uuid is null or b.branch_id = $1::uuid)
      order by b.expiry_date asc limit 6`,
    [branchId],
  );

  const lowStock = await q(
    `select p.name_ar, p.min_stock, coalesce(sum(b.qty_on_hand),0)::int as stock
       from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
      where p.active group by p.id having coalesce(sum(b.qty_on_hand),0) <= p.min_stock
      order by stock asc limit 6`,
    [branchId],
  );

  return (
    <>
      <PageHeader title={t(safe, "today_title")} subtitle={t(safe, "demo_notice")} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t(safe, "today_sales")} value={egp(totals?.total ?? 0, safe)} tone="ok" />
        <Stat label={t(safe, "today_count")} value={Number(totals?.count ?? 0)} />
        <Stat label={t(safe, "today_cash")} value={egp(totals?.cash ?? 0, safe)} />
        <Stat label={t(safe, "today_card")} value={egp(totals?.card ?? 0, safe)} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card card-pad table-wrap">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="h2">{t(safe, "recent_sales")}</h2>
            <Link className="text-xs font-bold text-teal-700 transition hover:underline" href={`/${safe}/sales`}>
              {safe === "ar" ? "كل المبيعات" : "All sales"} <span aria-hidden="true">↗</span>
            </Link>
          </div>
          {recent.length ? (
            <table className="table">
              <thead><tr><th>{t(safe, "time")}</th><th>{t(safe, "branch")}</th><th>{t(safe, "cashier")}</th><th className="text-end">{t(safe, "total")}</th><th>{t(safe, "status")}</th><th /></tr></thead>
              <tbody>
                {recent.map((s: any) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap tabular-nums text-xs text-ink/50">{new Date(s.created_at).toLocaleTimeString(safe === "ar" ? "ar-EG" : "en-GB")}</td>
                    <td>{s.branch_ar}</td>
                    <td className="text-ink/60">{s.cashier}</td>
                    <td className="text-end tabular-nums">{egp(s.total, safe)}</td>
                    <td><span className={s.status === "completed" ? "badge-ok" : s.status === "void" ? "badge-bad" : "badge-warn"}>{t(safe, `status_${s.status}` as any)}</span>{s.created_offline ? <span className="badge-muted ms-1 whitespace-nowrap text-[10px]">{t(safe, "offline_sale")}</span> : null}</td>
                    <td className="text-end"><Link className="text-xs font-semibold text-teal-700 hover:underline" href={`/${safe}/receipt/${s.id}`}>{t(safe, "invoice")}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty text={t(safe, "no_data")} />}
        </section>

        <div className="space-y-4">
          <section className="card card-pad">
            <h2 className="h2 mb-2">{t(safe, "near_expiry_list")}</h2>
            {nearExpiry.length ? (
              <ul className="space-y-1.5 text-sm">
                {nearExpiry.map((r: any, i: number) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition hover:bg-black/[.025]">
                    <span className="min-w-0 truncate">{r.name_ar} <span className="text-xs text-ink/40">· {r.batch_no}</span></span>
                    <span className={`shrink-0 rounded-lg px-2 py-1 text-xs tabular-nums ${Number(r.days_left) < 30 ? "bg-red-500/10 text-red-600" : "bg-amber-500/10 text-amber-600"}`}>
                      {r.expiry_date} · {r.qty_on_hand}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <Empty text={t(safe, "no_data")} />}
          </section>

          <section className="card card-pad">
            <h2 className="h2 mb-2">{t(safe, "low_stock_list")}</h2>
            {lowStock.length ? (
              <ul className="space-y-1.5 text-sm">
                {lowStock.map((r: any, i: number) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition hover:bg-black/[.025]">
                    <span className="min-w-0 truncate">{r.name_ar}</span>
                    <span className="shrink-0 rounded-lg bg-red-500/10 px-2 py-1 text-xs tabular-nums text-red-600">{r.stock} / {r.min_stock}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty text={t(safe, "no_data")} />}
          </section>
        </div>
      </div>
    </>
  );
}
