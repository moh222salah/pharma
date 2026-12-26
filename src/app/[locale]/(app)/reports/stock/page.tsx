import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { num } from "@/lib/money";
import { PageHeader, Stat, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

/**
 * The stock report: what a storekeeper is answerable for, and nothing about money.
 *
 * The money report needs `reports.branch` because it carries sales, payments and receivables. This
 * one needs `reports.stock` and counts units, shelves and dates: what is on hand, what is under its
 * minimum, what is near expiry and what has already expired. Splitting the two is what lets a
 * storekeeper see a report without seeing the shop's takings.
 */
export default async function StockReportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "reports.stock");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  /* A number with no scope next to a number with a different scope is how a real disagreement
     starts, so the page says which shelf it is counting. */
  const [branchRow] = branchId
    ? await q<{ name_ar: string }>(`select name_ar from branches where id = $1`, [branchId])
    : [];
  const scope = branchRow?.name_ar ?? t(safe, "all_branches");

  const [totals] = await q<any>(
    `select coalesce(sum(b.qty_on_hand),0)::int as units,
            count(*)::int as batches,
            count(*) filter (where b.expiry_date is not null
              and b.expiry_date < (now() at time zone 'Africa/Cairo')::date)::int as expired,
            count(*) filter (where b.expiry_date is not null
              and b.expiry_date >= (now() at time zone 'Africa/Cairo')::date
              and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90)::int as near
       from batches b
       join products p on p.id = b.product_id and p.active
       join branches br on br.id = b.branch_id and not br.is_test
      where b.qty_on_hand > 0 and ($1::uuid is null or b.branch_id = $1::uuid)`,
    [branchId],
  );
  const low = await q<any>(
    `select p.name_${safe} as name_ar, p.sku, p.min_stock,
            coalesce((select sum(b.qty_on_hand) from batches b
                       where b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)),0)::int as on_hand
       from products p
      where p.active and p.min_stock > 0
        and coalesce((select sum(b.qty_on_hand) from batches b
                       where b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)),0) < p.min_stock
      order by (p.min_stock - coalesce((select sum(b.qty_on_hand) from batches b
                 where b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)),0)) desc
      limit 40`,
    [branchId],
  );
  const near = await q<any>(
    `select p.name_${safe} as name_ar, p.sku, b.batch_no, b.qty_on_hand, b.expiry_date,
            (b.expiry_date - (now() at time zone 'Africa/Cairo')::date) as days_left
       from batches b join products p on p.id = b.product_id and p.active
       join branches br on br.id = b.branch_id and not br.is_test
      where b.qty_on_hand > 0 and b.expiry_date is not null
        and b.expiry_date <= (now() at time zone 'Africa/Cairo')::date + 90
        and ($1::uuid is null or b.branch_id = $1::uuid)
      order by b.expiry_date asc limit 40`,
    [branchId],
  );

  return (
    <>
      <PageHeader title={t(safe, "stock_report_title")} subtitle={`${scope} · ${t(safe, "stock_report_sub")}`} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "units_on_hand")} value={num(totals?.units ?? 0, safe)} icon="stock" index={0} />
        <Stat label={t(safe, "batches_count")} value={num(totals?.batches ?? 0, safe)} icon="stock" index={1} />
        <Stat label={t(safe, "near_expiry")} value={num(totals?.near ?? 0, safe)} tone={(totals?.near ?? 0) > 0 ? "warn" : "ok"} icon="shifts" index={2} />
        <Stat label={t(safe, "expired_batches")} value={num(totals?.expired ?? 0, safe)} tone={(totals?.expired ?? 0) > 0 ? "bad" : "ok"} icon="shifts" index={3} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card overflow-hidden">
          <div className="activity-head">
            <h2 className="h2">{t(safe, "low_stock_list")}</h2>
            <span className="text-xs tabular-nums text-muted">{num(low.length, safe)}</span>
          </div>
          {low.length ? (
            <div className="overflow-x-auto">
              <table data-table="stock-low" className="table min-w-[420px]">
                <thead><tr><th>{t(safe, "name_ar")}</th><th className="text-end">{t(safe, "on_hand")}</th><th className="text-end">{t(safe, "min_stock")}</th></tr></thead>
                <tbody>
                  {low.map((r: any) => (
                    <tr key={r.sku} data-row>
                      <td><div className="font-medium leading-snug">{r.name_ar}</div><div className="font-mono text-[11px] text-muted">{r.sku}</div></td>
                      <td className="text-end tabular-nums font-semibold text-warn">{r.on_hand}</td>
                      <td className="text-end tabular-nums text-muted">{r.min_stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="p-4"><Empty text={t(safe, "low_stock_empty")} /></div>}
        </section>
        <section className="card overflow-hidden">
          <div className="activity-head">
            <h2 className="h2">{t(safe, "near_expiry_list")}</h2>
            <span className="text-xs tabular-nums text-muted">{num(near.length, safe)}</span>
          </div>
          {near.length ? (
            <div className="overflow-x-auto">
              <table data-table="stock-near" className="table min-w-[420px]">
                <thead><tr><th>{t(safe, "name_ar")}</th><th>{t(safe, "batch_no")}</th><th className="text-end">{t(safe, "stock_left")}</th><th className="text-end">{t(safe, "days_left")}</th></tr></thead>
                <tbody>
                  {near.map((r: any) => (
                    <tr key={`${r.sku}-${r.batch_no}`} data-row>
                      <td><div className="font-medium leading-snug">{r.name_ar}</div><div className="font-mono text-[11px] text-muted">{r.sku}</div></td>
                      <td className="font-mono text-[11px] text-muted">{r.batch_no}</td>
                      <td className="text-end tabular-nums">{r.qty_on_hand}</td>
                      <td className={`text-end tabular-nums font-semibold ${Number(r.days_left) < 0 ? "text-danger" : "text-warn"}`}>{num(r.days_left, safe)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="p-4"><Empty text={t(safe, "empty_checked")} /></div>}
        </section>
      </div>
    </>
  );
}
