import { q } from "@/lib/db";
import { fmtDate } from "@/lib/dates";
import { DateField } from "@/components/DateField";
import { methodLabel } from "@/lib/labels";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { ConflictTasks } from "@/components/ConflictTasks";
import { PageHeader, Empty, Stat, MoneyValue } from "@/components/ui";
import { BranchCard } from "@/components/BranchCards";
import { egp } from "@/lib/money";
import { ShareBars } from "@/components/charts";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "reports.branch");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  const today = new Date().toISOString().slice(0, 10);
  const from = sp.from || today;
  const to = sp.to || from;

  const byBranch = await q<any>(
    `select b.id, b.name_${safe} as name_ar,
            coalesce((select sum(s.total) from sales s where s.branch_id = b.id and (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date and s.status <> 'void'),0)::text as total,
            coalesce((select count(*) from sales s where s.branch_id = b.id and (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date and s.status <> 'void'),0)::int as receipts,
            coalesce((select sum(r.total) from returns r where r.branch_id = b.id and r.voided_at is null and (r.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date),0)::text as refunds
       from branches b where ($3::uuid is null or b.id = $3::uuid) and not b.is_test order by b.code`,
    [from, to, branchId],
  );
  const byPayment = await q<any>(
    `select sp.method, coalesce(sum(sp.amount),0)::text as amount
       from sale_payments sp
       join sales s on s.id = sp.sale_id
       join branches br on br.id = s.branch_id and not br.is_test
      where (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date and s.status <> 'void'
        and ($3::uuid is null or s.branch_id = $3::uuid)
      group by sp.method order by amount desc`,
    [from, to, branchId],
  );
  const top = await q<any>(
    `select p.name_${safe} as name_ar, sum(sl.qty)::int as qty, sum(sl.line_total)::text as total
       from sale_lines sl
       join sales s on s.id = sl.sale_id
       join products p on p.id = sl.product_id
       join branches br on br.id = s.branch_id and not br.is_test
      where (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date and s.status <> 'void'
        and ($3::uuid is null or s.branch_id = $3::uuid)
        -- an item the build's own checks created is not a best seller
        and p.sku not like 'BC-%' and p.sku not like 'DAY-%' and p.sku not like 'SURV-%'
        and p.sku not like 'INTG-%' and p.sku not like 'RET-%' and p.sku not like 'P-100%'
        and p.name_ar not like 'صنف %'
      group by p.name_${safe} order by qty desc limit 8`,
    [from, to, branchId],
  );
  // What the branch is owed on customer accounts, and how many invoices carry a prescription.
  const receivables = await q<any>(
    `select coalesce(sum(case when l.kind = 'charge' then l.amount else -l.amount end),0)::text as owed
       from customer_ledger l`,
  );
  const rx = await q<any>(
    `select count(*)::int as prescriptions,
            count(distinct coalesce(nullif(s.doctor_name,''), null))::int as doctors
       from sales s
       join branches br on br.id = s.branch_id and not br.is_test
      where s.prescription_no is not null and s.status <> 'void'
        and (s.created_at at time zone 'Africa/Cairo')::date between $1::date and $2::date
        and ($3::uuid is null or s.branch_id = $3::uuid)`,
    [from, to, branchId],
  );
  const conflicts = await q<any>(
    `select c.id, c.client_id, c.kind, c.detail, c.created_at, b.name_${safe} as branch_ar,
            p.name_${safe} as product_ar, p.name_en as product_en
       from sync_conflicts c
       left join products p on p.id::text = c.detail->>'product_id'
       left join branches b on b.id = c.branch_id and not b.is_test
      where c.resolved_at is null and ($1::uuid is null or c.branch_id = $1::uuid)
      order by c.created_at desc limit 50`,
    [branchId],
  );

  const resolvedConflicts = await q<{ n: number }>(
    `select count(*)::int as n from sync_conflicts c
      where c.resolved_at is not null and ($1::uuid is null or c.branch_id = $1::uuid)`,
    [branchId],
  );

  const paymentTotal = byPayment.reduce((sum, p) => sum + Number(p.amount), 0);
  const salesTotal = byBranch.reduce((sum, b) => sum + Number(b.total), 0);

  return (
    <>
      <PageHeader
        title={t(safe, "reports_title")}
        subtitle={`${t(safe, "date_from")} ${fmtDate(from)} · ${t(safe, "date_to")} ${fmtDate(to)}`}
        actions={
          <form className="flex flex-wrap items-end gap-2">
            <div className="w-[10.5rem]"><DateField name="from" defaultValue={from} label={t(safe, "date_from")} locale={safe} /></div>
            <div className="w-[10.5rem]"><DateField name="to" defaultValue={to} label={t(safe, "date_to")} locale={safe} /></div>
            <button className="btn-primary">{t(safe, "show")}</button>
          </form>
        }
      />

      {(() => {
        const biggest = Math.max(1, ...byBranch.map((b) => Number(b.total)));
        return (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {byBranch.map((b, i) => {
              const net = Number(b.total) - Number(b.refunds);
              return (
                <BranchCard
                  key={b.id}
                  index={i}
                  title={b.name_ar}
                  value={<MoneyValue amount={b.total} locale={safe} />}
                  share={Number(b.total) / biggest}
                  metrics={[
                    { label: t(safe, "today_count"), value: String(b.receipts) },
                    { label: t(safe, "refund_total"), value: egp(b.refunds, safe), tone: Number(b.refunds) > 0 ? "warn" : undefined },
                  ]}
                  note={`${t(safe, "net_sales")} ${egp(net, safe)}`}
                />
              );
            })}
            <Stat label={t(safe, "receivables")} value={egp(Number(receivables[0]?.owed ?? 0), safe)} icon="reports" />
            <Stat label={t(safe, "prescriptions")} value={String(rx[0]?.prescriptions ?? 0)}
                  hint={`${t(safe, "doctors_count")} ${rx[0]?.doctors ?? 0}`} icon="availability" />
          </div>
        );
      })()}



      {/* The children of a grid are allowed to be narrower than their content: without this a
          long supplier name pushes the card past the phone's edge and the page scrolls sideways. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card card-pad">
          <h2 className="h2 mb-2">{t(safe, "by_payment")}</h2>
          {byPayment.length ? (
            <>
              <ShareBars rows={byPayment.map((p) => ({ label: methodLabel(safe, p.method), value: Number(p.amount), text: egp(p.amount, safe) }))} />
              <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-sm">
                <span className="text-muted">{t(safe, "total")}</span>
                <span className="tabular-nums font-semibold" data-testid="payments-total">{egp(paymentTotal, safe)}</span>
              </div>
              <p className={`mt-1 text-[11px] ${Math.abs(paymentTotal - salesTotal) < 0.01 ? "text-muted" : "text-warn"}`} data-testid="payments-reconcile">
                {Math.abs(paymentTotal - salesTotal) < 0.01
                  ? t(safe, "matches_sales_total")
                  : `${t(safe, "difference")} ${egp(paymentTotal - salesTotal, safe)}`}
              </p>
            </>
          ) : <Empty text={t(safe, "empty_checked")} />}
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-2">{t(safe, "top_products")}</h2>
          {top.length ? (
            <ShareBars rows={top.map((p) => ({ label: p.name_ar, value: p.qty, text: `${p.qty} · ${egp(p.total, safe)}` }))} />
          ) : <Empty text={t(safe, "empty_checked")} />}
        </section>
      </div>

      <section className="card card-pad mt-4">
        <h2 className="h2 mb-1">{t(safe, "sync_conflicts")}</h2>
        <p className="muted mb-2">{t(safe, "conflict_note")}</p>
        <ConflictTasks locale={safe} rows={conflicts} resolvedCount={resolvedConflicts[0]?.n ?? 0} />
      </section>
    </>
  );
}
