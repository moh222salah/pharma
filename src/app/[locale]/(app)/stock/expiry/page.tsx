import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { egp } from "@/lib/money";

export const dynamic = "force-dynamic";

/** What is going off, when, and what it is worth at cost — read from the batch rows themselves. */
export default async function ExpiryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;

  const rows = await q<{ batch_no: string; product: string; expiry: string; days: number; qty: number; cost: string; value: string }>(
    `select b.batch_no, p.name_${safe} as product, to_char(b.expiry_date,'YYYY-MM-DD') as expiry,
            (b.expiry_date - (now() at time zone 'Africa/Cairo')::date)::int as days,
            b.qty_on_hand as qty, coalesce(b.cost,0)::text as cost,
            (b.qty_on_hand * coalesce(b.cost,0))::text as value
       from batches b join products p on p.id = b.product_id
      where b.qty_on_hand > 0 and p.active and b.expiry_date is not null
        and ($1::uuid is null or b.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
      order by b.expiry_date asc limit 300`,
    [branchId],
  );
  const bucket = (d: number) => (d < 0 ? "expired" : d <= 30 ? "d30" : d <= 90 ? "d90" : "later");
  const sums = rows.reduce((acc, r) => {
    const b = bucket(r.days);
    acc[b].n += 1; acc[b].value += Number(r.value);
    return acc;
  }, { expired: { n: 0, value: 0 }, d30: { n: 0, value: 0 }, d90: { n: 0, value: 0 }, later: { n: 0, value: 0 } });

  return (
    <>
      <PageHeader title={t(safe, "expiry_title")} subtitle={t(safe, "expiry_sub")} />
      <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {(["expired", "d30", "d90", "later"] as const).map((k) => (
          <Stat key={k} label={t(safe, `exp_${k}` as "exp_expired")} value={egp(sums[k].value, safe)} hint={`${sums[k].n}`} />
        ))}
      </div>
      {rows.length ? (
        <div className="card overflow-hidden">
          <table className="w-full text-[12.5px]">
            <thead className="bg-surface-2 text-[11px] text-muted">
              <tr>
                <th className="p-2 text-start">{t(safe, "product")}</th>
                <th className="p-2 text-start">{t(safe, "batch")}</th>
                <th className="p-2 text-start">{t(safe, "expiry")}</th>
                <th className="p-2 text-end">{t(safe, "days_left")}</th>
                <th className="p-2 text-end">{t(safe, "qty")}</th>
                <th className="p-2 text-end">{t(safe, "value_at_cost")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.batch_no}-${i}`} className="border-t border-line">
                  <td className="p-2">{r.product}</td>
                  <td className="p-2 tabular-nums text-muted" dir="ltr">{r.batch_no}</td>
                  <td className="p-2 tabular-nums" dir="ltr">{fmtDate(new Date(r.expiry))}</td>
                  <td className={`p-2 text-end tabular-nums ${r.days < 0 ? "text-danger" : r.days <= 90 ? "text-warn" : ""}`}>
                  {r.days < 0 ? `${t(safe, "expired_since")} ${Math.abs(r.days)} ${t(safe, "day_unit")}` : r.days === 0 ? t(safe, "expires_today") : `${r.days}`}
                </td>
                  <td className="p-2 text-end tabular-nums" dir="ltr">{r.qty}</td>
                  <td className="p-2 text-end tabular-nums" dir="ltr">{egp(r.value, safe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text={t(safe, "empty_checked")} />}
    </>
  );
}
