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

  const trend = await q<{ day: string; total: string; count: string }>(
    `select to_char(days.day, 'YYYY-MM-DD') as day,
            coalesce(sum(s.total),0)::text as total,
            count(s.id)::text as count
       from generate_series(current_date - interval '6 days', current_date, interval '1 day') as days(day)
       left join sales s on s.created_at::date = days.day::date
         and s.status <> 'void'
         and ($1::uuid is null or s.branch_id = $1::uuid)
      group by days.day order by days.day`,
    [branchId],
  );

  const paymentMix = await q<{ method: string; amount: string }>(
    `select sp.method, coalesce(sum(sp.amount),0)::text as amount
       from sale_payments sp join sales s on s.id = sp.sale_id
      where s.created_at::date = current_date and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
      group by sp.method order by sum(sp.amount) desc`,
    [branchId],
  );

  const recent = await q(
    `select s.id, s.total::text, s.status, s.created_at, s.created_offline, u.name as cashier, b.name_ar as branch_ar, b.name_en as branch_en
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
      order by s.created_at desc limit 8`,
    [branchId],
  );

  const nearExpiry = await q(
    `select p.name_ar, p.name_en, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, (b.expiry_date - current_date) as days_left
       from batches b join products p on p.id = b.product_id
      where b.qty_on_hand > 0 and b.expiry_date <= current_date + 90
        and ($1::uuid is null or b.branch_id = $1::uuid)
      order by b.expiry_date asc limit 6`,
    [branchId],
  );

  const lowStock = await q(
    `select p.name_ar, p.name_en, p.min_stock, coalesce(sum(b.qty_on_hand),0)::int as stock
       from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
      where p.active group by p.id having coalesce(sum(b.qty_on_hand),0) <= p.min_stock
      order by stock asc limit 6`,
    [branchId],
  );

  const trendMax = Math.max(1, ...trend.map((day) => Number(day.total)));
  const paymentTotal = paymentMix.reduce((sum, item) => sum + Number(item.amount), 0);
  const paymentLabel = (method: string) => {
    const labels: Record<string, [string, string]> = {
      cash: ["نقدي", "Cash"],
      card: ["بطاقة", "Card"],
      wallet: ["محفظة إلكترونية", "E-wallet"],
      instapay: ["إنستاباي", "InstaPay"],
      bank: ["تحويل بنكي", "Bank transfer"],
    };
    return labels[method]?.[safe === "ar" ? 0 : 1] ?? method;
  };

  return (
    <>
      <PageHeader title={t(safe, "today_title")} subtitle={t(safe, "demo_notice")} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t(safe, "today_sales")} value={egp(totals?.total ?? 0, safe)} tone="ok" />
        <Stat label={t(safe, "today_count")} value={Number(totals?.count ?? 0)} />
        <Stat label={t(safe, "today_cash")} value={egp(totals?.cash ?? 0, safe)} />
        <Stat label={t(safe, "today_card")} value={egp(totals?.card ?? 0, safe)} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <section className="card card-pad">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="h2">{safe === "ar" ? "اتجاه المبيعات" : "Sales trend"}</h2>
              <p className="form-hint">{safe === "ar" ? "آخر 7 أيام · الفواتير غير الملغاة" : "Last 7 days · excluding void receipts"}</p>
            </div>
            <span className="badge-muted">{safe === "ar" ? "7 أيام" : "7 days"}</span>
          </div>
          {trend.length ? (
            <div className="grid h-44 grid-cols-7 items-end gap-2 sm:gap-3" role="img" aria-label={safe === "ar" ? "رسم بياني لمبيعات آخر سبعة أيام" : "Sales chart for the last seven days"}>
              {trend.map((day) => {
                const amount = Number(day.total);
                const height = amount > 0 ? Math.max(7, (amount / trendMax) * 100) : 2;
                const label = new Date(day.day + "T12:00:00").toLocaleDateString(safe === "ar" ? "ar-EG" : "en-GB", { weekday: "short" });
                return (
                  <div key={day.day} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
                    <span className="max-w-full truncate text-[9px] tabular-nums" style={{ color: "var(--muted)" }}>{amount > 0 ? egp(amount, safe) : "—"}</span>
                    <div className="flex h-28 w-full items-end overflow-hidden rounded-xl" style={{ background: "var(--surface-soft)" }}>
                      <div className="w-full rounded-xl transition-all duration-500" style={{ height: height + "%", background: "linear-gradient(180deg,var(--brand),var(--brand-strong))", boxShadow: "0 5px 18px -10px var(--brand)" }} title={day.day + ": " + egp(amount, safe) + " · " + day.count} />
                    </div>
                    <span className="text-[10px] font-semibold" style={{ color: "var(--muted)" }}>{label}</span>
                  </div>
                );
              })}
            </div>
          ) : <Empty text={t(safe, "no_data")} />}
        </section>

        <section className="card card-pad">
          <div className="mb-4">
            <h2 className="h2">{safe === "ar" ? "طرق الدفع اليوم" : "Today's payment mix"}</h2>
            <p className="form-hint">{safe === "ar" ? "توزيع المدفوعات المسجلة فعليًا" : "Distribution of recorded payments"}</p>
          </div>
          {paymentMix.length && paymentTotal > 0 ? (
            <div className="space-y-4">
              {paymentMix.map((item) => {
                const amount = Number(item.amount);
                const share = (amount / paymentTotal) * 100;
                return (
                  <div key={item.method}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold">{paymentLabel(item.method)}</span>
                      <span className="tabular-nums" style={{ color: "var(--muted)" }}>{egp(amount, safe)} · {share.toFixed(1)}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--surface-soft)" }}>
                      <div className="h-full rounded-full transition-all duration-500" style={{ width: share + "%", background: "linear-gradient(90deg,var(--brand),var(--accent))" }} />
                    </div>
                  </div>
                );
              })}
              <div className="section-divider flex items-center justify-between pt-3 text-xs font-bold">
                <span>{safe === "ar" ? "إجمالي المدفوعات" : "Total payments"}</span>
                <span className="tabular-nums" style={{ color: "var(--brand-strong)" }}>{egp(paymentTotal, safe)}</span>
              </div>
            </div>
          ) : <Empty text={t(safe, "no_data")} />}
        </section>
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
                    <td>{safe === "ar" ? s.branch_ar : s.branch_en}</td>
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
            <h2 className="h2 mb-2">{safe === "ar" ? "دفعات قرب انتهاء الصلاحية أو منتهية" : "Near-expiry and expired batches"}</h2>
            {nearExpiry.length ? (
              <ul className="space-y-1.5 text-sm">
                {nearExpiry.map((r: any, i: number) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition hover:bg-black/[.025]">
                    <span className="min-w-0 truncate">{safe === "ar" ? r.name_ar : r.name_en} <span className="text-xs text-ink/40">· {r.batch_no}</span></span>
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
                    <span className="min-w-0 truncate">{safe === "ar" ? r.name_ar : r.name_en}</span>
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
