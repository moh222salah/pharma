import Link from "next/link";
import { ListTools } from "@/components/ListTools";
import { fmtDateTime } from "@/lib/dates";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp, num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function SalesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ period?: string }> }) {
  const { locale } = await params;
  // The period is one of four words from the toolbar; anything else falls back to all.
  const asked = (await searchParams).period ?? "all";
  const period = ["today", "7", "30", "all"].includes(asked) ? asked : "all";
  const since =
    period === "today" ? "and (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date"
    : period === "7" ? "and (s.created_at at time zone 'Africa/Cairo')::date >= (now() at time zone 'Africa/Cairo')::date - 6"
    : period === "30" ? "and (s.created_at at time zone 'Africa/Cairo')::date >= (now() at time zone 'Africa/Cairo')::date - 29"
    : "";
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "pos.sell");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  const sales = await q(
    `select s.id, s.receipt_no, s.serial_no, s.total::text, s.status, s.created_at, s.created_offline, u.name as cashier, b.name_ar as branch_ar,
            (select count(*)::int from sale_lines sl where sl.sale_id = s.id) as lines
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
        ${since}
      order by s.created_at desc limit 100`,
    [branchId],
  );

  // The day's own figures, from the same two sources the rows come from, so the strip
  // and the list can never disagree about which branches they mean.
  const day = (
    await q<{ sales_total: string; receipts: number }>(
      `select coalesce(sum(s.total),0)::text as sales_total, count(*)::int as receipts
         from sales s join branches b on b.id = s.branch_id and not b.is_test
        where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status <> 'void'
          and ($1::uuid is null or s.branch_id = $1::uuid)`,
      [branchId],
    )
  )[0];
  const dayReturns = (
    await q<{ refunds: string; count: number }>(
      `select coalesce(sum(r.total),0)::text as refunds, count(*)::int as count
         from returns r join branches b on b.id = r.branch_id and not b.is_test
        where r.voided_at is null and (r.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and ($1::uuid is null or r.branch_id = $1::uuid)`,
      [branchId],
    )
  )[0];
  const salesTotal = Number(day?.sales_total ?? 0);
  const refundsTotal = Number(dayReturns?.refunds ?? 0);
  const netTotal = Math.round((salesTotal - refundsTotal) * 100) / 100;
  const listed = sales.reduce((sum: number, s: any) => sum + Number(s.total), 0);

  return (
    <>
      <PageHeader
        title={t(safe, "sales_title")}
        metrics={[
          { label: t(safe, "today_sales"), value: egp(Number(day?.sales_total ?? 0), safe) },
          { label: t(safe, "receipts"), value: num(Number(day?.receipts ?? 0), safe) },
          { label: t(safe, "refunds"), value: egp(Number(dayReturns?.refunds ?? 0), safe) },
        ]}
      />

      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "sales_title")} value={egp(salesTotal, safe)} hint={t(safe, "sales_today_hint")} icon="sales" index={0} />
        <Stat label={t(safe, "today_count")} value={String(day?.receipts ?? 0)} hint={t(safe, "invoices_today")} index={1} />
        <Stat label={t(safe, "refund_total")} value={egp(refundsTotal, safe)}
              hint={`${t(safe, "returns_title")} ${num(dayReturns?.count ?? 0, safe)}`}
              tone={refundsTotal > 0 ? "warn" : "default"} index={2} />
        <Stat label={t(safe, "net_sales")} value={egp(netTotal, safe)}
              hint={`${t(safe, "sales_title")} − ${t(safe, "refund_total")}`} tone="ok" index={3} />
      </div>

      <div className="card overflow-hidden">
        {/* One block: the period, the filter and the rows it is filtering. */}
        <div className="border-b border-line p-3">
          <div className="mb-2 flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t(safe, "period")}>
            {([["today", "period_today"], ["7", "last_7_days"], ["30", "last_30_days"], ["all", "all_time"]] as const).map(([id, key]) => (
              <Link
                key={id} href={`/${safe}/sales?period=${id}`} role="tab" aria-selected={period === id}
                data-testid={`period-${id}`}
                className={`btn btn-sm border ${period === id ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink hover:bg-surface-2"}`}
              >
                {t(safe, key)}
              </Link>
            ))}
          </div>
          <ListTools target="sales" placeholder={t(safe, "search_placeholder")} locale={safe} />
        </div>
        {sales.length ? (
          <table data-table="sales" className="table">
            <thead>
              <tr>
                <th>{t(safe, "invoice")}</th>
                <th className="hidden sm:table-cell">{t(safe, "time")}</th>
                <th>{t(safe, "branch")}</th>
                <th className="hidden sm:table-cell">{t(safe, "cashier")}</th>
                <th className="hidden sm:table-cell">{t(safe, "qty")}</th>
                <th className="hidden sm:table-cell">{t(safe, "status")}</th>
                <th className="text-end">{t(safe, "total")}</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s: any) => (
                <tr key={s.id} data-row>
                  <td><Link className="font-mono text-xs text-accent" href={`/${safe}/receipt/${s.id}`} dir="ltr">{s.receipt_no ?? `#${s.serial_no ?? "—"}`}</Link></td>
                  <td className="hidden whitespace-nowrap text-xs text-muted sm:table-cell">{fmtDateTime(s.created_at)}</td>
                  <td className="whitespace-nowrap">{s.branch_ar}</td>
                  <td className="hidden text-muted sm:table-cell">{s.cashier}</td>
                  <td className="hidden tabular-nums sm:table-cell">{s.lines}</td>
                  <td className="hidden sm:table-cell">
                    <span className={s.status === "completed" ? "badge-ok" : s.status === "void" ? "badge-bad" : "badge-warn"}>
                      {t(safe, `status_${s.status}` as any)}
                    </span>
                    {s.created_offline ? <span className="badge-muted ms-1">{t(safe, "offline_sale")}</span> : null}
                  </td>
                  <td className="text-end tabular-nums">{egp(s.total, safe)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6} className="text-xs text-muted">
                  {t(safe, "shown_total")} · {num(sales.length, safe)} {t(safe, "today_count")}
                </td>
                <td className="text-end font-semibold tabular-nums" data-testid="sales-listed-total">{egp(listed, safe)}</td>
              </tr>
            </tfoot>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>
    </>
  );
}
