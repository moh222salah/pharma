import Link from "next/link";
import { InvoiceList, type SaleRow } from "@/components/HomeInteractive";
import { fmtDateTime } from "@/lib/dates";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { ownRecordsOnly } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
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
  const user = await requirePage(safe, "sales.view");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  // A cashier reads the invoices he rang. His own figures, from his own rows, not the branch's.
  const ownOnly = ownRecordsOnly(user) ? user.id : null;
  const sales = await q(
    `select s.id, s.receipt_no, s.serial_no, s.total::text, s.status, s.created_at, s.created_offline, s.direct, u.name as cashier, b.name_ar as branch_ar,
            (select count(*)::int from sale_lines sl where sl.sale_id = s.id) as lines,
            (select string_agg(distinct sp.method, '+') from sale_payments sp where sp.sale_id = s.id) as methods
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
        and ($2::uuid is null or s.cashier_id = $2::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
        ${since}
      order by s.created_at desc limit 100`,
    [branchId, ownOnly],
  );

  // The day's own figures, from the same two sources the rows come from, so the strip
  // and the list can never disagree about which branches they mean.
  const day = (
    await q<{ sales_total: string; receipts: number }>(
      `select coalesce(sum(s.total),0)::text as sales_total, count(*)::int as receipts
         from sales s join branches b on b.id = s.branch_id and not b.is_test
        where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status <> 'void'
          and ($1::uuid is null or s.branch_id = $1::uuid)
          and ($2::uuid is null or s.cashier_id = $2::uuid)`,
      [branchId, ownOnly],
    )
  )[0];
  const dayReturns = (
    await q<{ refunds: string; count: number }>(
      `select coalesce(sum(r.total),0)::text as refunds, count(*)::int as count
         from returns r join branches b on b.id = r.branch_id and not b.is_test
        where r.voided_at is null and (r.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
          and ($1::uuid is null or r.branch_id = $1::uuid)
          and ($2::uuid is null or r.user_id = $2::uuid)`,
      [branchId, ownOnly],
    )
  )[0];
  const listed = sales.reduce((sum: number, s: any) => sum + Number(s.total), 0);
  // The same rows the home screen reads, in the same shape: one list component for both screens, so
  // a person who learned to read the ledger on the home screen reads this one without relearning.
  const rows: SaleRow[] = sales.map((s: any) => ({
    id: s.id,
    serial: s.receipt_no ?? s.serial_no ?? "—",
    time: fmtDateTime(s.created_at),
    branch: s.branch_ar,
    totalText: egp(s.total, safe),
    offline: Boolean(s.created_offline),
    method: s.methods === "cash" ? "cash" : s.methods === "card" ? "card" : "other",
    state: s.status === "void" ? "void" : (s.methods ?? "").includes("credit") ? "credit" : "paid",
    by: s.cashier ?? "",
    direct: Boolean(s.direct),
  }));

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

      {/* One block: the period, the filter and the rows it is filtering, under a strip that names
          the block the way the home screen's ledger does. */}
      <section className="card overflow-hidden">
        <div className="activity-head">
          <h2 className="h2">{t(safe, "sales_title")}</h2>
          <span className="text-xs text-muted tabular-nums">{num(sales.length, safe)}</span>
        </div>
        <div className="p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t(safe, "period")}>
            {([["today", "period_today"], ["7", "last_7_days"], ["30", "last_30_days"], ["all", "all_time"]] as const).map(([id, key]) => (
              <Link
                key={id} href={`/${safe}/sales?period=${id}`} role="tab" aria-selected={period === id}
                data-testid={`period-${id}`}
                className={`btn btn-sm min-h-11 border ${period === id ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink hover:bg-surface-2"}`}
              >
                {t(safe, key)}
              </Link>
            ))}
          </div>
          {rows.length ? (
            <>
              <InvoiceList locale={safe} rows={rows} initial={20} />
              <p className="mt-3 flex items-baseline justify-between gap-2 border-t border-line pt-2 text-xs text-muted">
                <span>{t(safe, "shown_total")}</span>
                <span className="font-semibold text-ink tabular-nums" data-testid="sales-listed-total">{egp(listed, safe)}</span>
              </p>
            </>
          ) : <div className="p-3"><Empty text={t(safe, "empty_checked")} /></div>}
        </div>
      </section>
    </>
  );
}
