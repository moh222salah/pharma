import { q } from "@/lib/db";
import { describeConflict } from "@/lib/conflicts";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { DateField } from "@/components/DateField";
import { methodLabel } from "@/lib/labels";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp } from "@/lib/money";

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
  const branchId = user.role === "owner" ? null : user.branch_id;
  const today = new Date().toISOString().slice(0, 10);
  const from = sp.from || today;
  const to = sp.to || from;

  const byBranch = await q<any>(
    `select b.id, b.name_ar,
            coalesce((select sum(s.total) from sales s where s.branch_id = b.id and s.created_at::date between $1::date and $2::date and s.status <> 'void'),0)::text as total,
            coalesce((select count(*) from sales s where s.branch_id = b.id and s.created_at::date between $1::date and $2::date and s.status <> 'void'),0)::int as receipts,
            coalesce((select sum(r.total) from returns r where r.branch_id = b.id and r.created_at::date between $1::date and $2::date),0)::text as refunds
       from branches b where ($3::uuid is null or b.id = $3::uuid) order by b.code`,
    [from, to, branchId],
  );
  const byPayment = await q<any>(
    `select sp.method, coalesce(sum(sp.amount),0)::text as amount
       from sale_payments sp join sales s on s.id = sp.sale_id
      where s.created_at::date between $1::date and $2::date and s.status <> 'void'
        and ($3::uuid is null or s.branch_id = $3::uuid)
      group by sp.method order by amount desc`,
    [from, to, branchId],
  );
  const top = await q<any>(
    `select p.name_ar, sum(sl.qty)::int as qty, sum(sl.line_total)::text as total
       from sale_lines sl join sales s on s.id = sl.sale_id join products p on p.id = sl.product_id
      where s.created_at::date between $1::date and $2::date and s.status <> 'void'
        and ($3::uuid is null or s.branch_id = $3::uuid)
      group by p.id order by qty desc limit 8`,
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
      where s.prescription_no is not null and s.status <> 'void'
        and s.created_at::date between $1::date and $2::date
        and ($3::uuid is null or s.branch_id = $3::uuid)`,
    [from, to, branchId],
  );
  const conflicts = await q<any>(
    `select c.client_id, c.kind, c.detail, c.created_at,
            p.name_ar as product_ar, p.name_en as product_en
       from sync_conflicts c
       left join products p on p.id::text = c.detail->>'product_id'
      where ($1::uuid is null or c.branch_id = $1::uuid)
      order by c.created_at desc limit 10`,
    [branchId],
  );

  return (
    <>
      <PageHeader
        title={t(safe, "reports_title")}
        subtitle={`${t(safe, "date_from")} ${fmtDate(from)} · ${t(safe, "date_to")} ${fmtDate(to)}`}
        actions={
          <form className="flex flex-wrap items-end gap-2">
            <div className="w-[10.5rem]"><DateField name="from" defaultValue={from} label={t(safe, "date_from")} locale={safe} /></div>
            <div className="w-[10.5rem]"><DateField name="to" defaultValue={to} label={t(safe, "date_to")} locale={safe} /></div>
            <button className="btn-ghost">{t(safe, "save")}</button>
          </form>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {byBranch.map((b) => (
          <Stat key={b.id} label={b.name_ar} value={egp(b.total, safe)}
                hint={`${b.receipts} ${t(safe, "today_count")} · ${t(safe, "refund_total")} ${egp(b.refunds, safe)}`} />
        ))}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={t(safe, "receivables")} value={egp(Number(receivables[0]?.owed ?? 0), safe)} />
        <Stat label={t(safe, "prescriptions")} value={String(rx[0]?.prescriptions ?? 0)}
              hint={`${rx[0]?.doctors ?? 0} ${t(safe, "doctor_name")}`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card card-pad">
          <h2 className="h2 mb-2">{t(safe, "by_payment")}</h2>
          {byPayment.length ? (
            <ul className="space-y-1.5 text-sm">
              {byPayment.map((p) => (
                <li key={p.method} className="flex justify-between"><span>{methodLabel(safe, p.method)}</span><span className="tabular-nums">{egp(p.amount, safe)}</span></li>
              ))}
            </ul>
          ) : <Empty text={t(safe, "no_data")} />}
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-2">{t(safe, "top_products")}</h2>
          {top.length ? (
            <ul className="space-y-1.5 text-sm">
              {top.map((p, i) => (
                <li key={i} className="flex justify-between"><span className="truncate">{p.name_ar}</span><span className="tabular-nums text-muted">{p.qty} · {egp(p.total, safe)}</span></li>
              ))}
            </ul>
          ) : <Empty text={t(safe, "no_data")} />}
        </section>
      </div>

      <section className="card card-pad mt-4">
        <h2 className="h2 mb-1">{t(safe, "sync_conflicts")}</h2>
        <p className="muted mb-2">{t(safe, "conflict_note")}</p>
        {conflicts.length ? (
          <ul className="space-y-1 text-xs">
            {conflicts.map((c, i) => {
              const said = describeConflict(safe, c);
              return (
                <li key={i} className="rounded-lg border border-line p-2.5" data-testid="conflict-row">
                  <div className="text-sm">{said.headline}</div>
                  <div className="mt-1 text-xs text-muted">{said.action}</div>
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[11px] text-muted">{t(safe, "conflict_details")}</summary>
                    <div className="mt-1 space-y-0.5 font-mono text-[11px] text-muted">
                      <div>{t(safe, "conflict_when")}: {fmtDateTime(c.created_at)}</div>
                      <div>{t(safe, "invoice")}: {c.client_id.slice(0, 8)}</div>
                      <pre className="whitespace-pre-wrap break-all">{JSON.stringify(c.detail, null, 2)}</pre>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : <Empty text={t(safe, "no_data")} />}
      </section>
    </>
  );
}
