import Link from "next/link";
import { fmtDate, fmtTime } from "@/lib/dates";
import { q, one } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat, Empty, MoneyValue } from "@/components/ui";
import { egp } from "@/lib/money";
import { Icon } from "@/components/Icon";
import { HourColumns, ShareBars } from "@/components/charts";

export const dynamic = "force-dynamic";

/** Cash plus cards does not always equal the day: the rest is what it is, named. */
function notCashOrCard(locale: Locale, totals: { credit?: string; wallet?: string } | null) {
  const parts: string[] = [];
  const credit = Number(totals?.credit ?? 0);
  const wallet = Number(totals?.wallet ?? 0);
  if (credit > 0) parts.push(`${locale === "ar" ? "آجل" : "credit"} ${egp(totals!.credit!, locale)}`);
  if (wallet > 0) parts.push(`${locale === "ar" ? "محفظة" : "wallet"} ${egp(totals!.wallet!, locale)}`);
  return parts.length ? parts.join(" · ") : undefined;
}

export default async function TodayPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "pos.sell");
  const branchId = user.role === "owner" ? null : user.branch_id;

  const totals = await one<{ total: string; count: string; cash: string; card: string; credit: string; wallet: string }>(
    `select coalesce(sum(s.total),0)::text as total, count(*)::text as count,
            coalesce(sum(case when sp.method='cash' then sp.amount end),0)::text as cash,
            coalesce(sum(case when sp.method='card' then sp.amount end),0)::text as card,
            coalesce(sum(case when sp.method='credit' then sp.amount end),0)::text as credit,
            coalesce(sum(case when sp.method='wallet' then sp.amount end),0)::text as wallet
       from sales s left join sale_payments sp on sp.sale_id = s.id
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)`,
    [branchId],
  );

  const hourly = await q<{ hour: number; total: string; count: number }>(
    `select extract(hour from s.created_at at time zone 'Africa/Cairo')::int as hour,
            sum(s.total)::text as total, count(*)::int as count
       from sales s
      where (s.created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date and s.status <> 'void'
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by 1 order by 1`,
    [branchId],
  );
  // Ten columns is what a phone can show without a bar dropping below a readable
  // width, so a long day shows its most recent ten hours rather than all of them.
  const lastHour = Math.min(Math.max(hourly[hourly.length - 1]?.hour ?? 17, (hourly[0]?.hour ?? 9) + 8), 23);
  const first = Math.max(hourly[0]?.hour ?? 9, lastHour - 9);
  const last = lastHour;
  const hours = Array.from({ length: last - first + 1 }, (_, i) => {
    const hour = first + i;
    const row = hourly.find((h) => h.hour === hour);
    return { hour, value: Number(row?.total ?? 0), title: `${hour}:00 · ${egp(row?.total ?? 0, safe)} · ${row?.count ?? 0}` };
  });
  const other = Math.max(0, Number(totals?.total ?? 0) - Number(totals?.cash ?? 0) - Number(totals?.card ?? 0));

  const recent = await q(
    `select s.id, s.serial_no, s.total::text, s.created_at, s.created_offline, b.name_${safe} as branch_ar
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      order by s.created_at desc limit 8`,
    [branchId],
  );

  const nearExpiry = await q(
    `select p.name_${safe} as name_ar, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, (b.expiry_date - current_date) as days_left
       from batches b join products p on p.id = b.product_id
      where p.active and b.qty_on_hand > 0 and b.expiry_date <= current_date + 90
        and ($1::uuid is null or b.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
      order by b.expiry_date asc limit 6`,
    [branchId],
  );

  const lowStock = await q(
    `select p.name_${safe} as name_ar, p.min_stock, coalesce(sum(b.qty_on_hand),0)::int as stock
       from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
      where p.active and p.min_stock > 0
        and not exists (select 1 from branches tb where tb.id = b.branch_id and tb.is_test)
      group by p.id having coalesce(sum(b.qty_on_hand),0) <= p.min_stock
      order by stock asc limit 6`,
    [branchId],
  );

  const popular = await q(
    `select sl.product_id, coalesce(p.name_${safe}, sl.name_snapshot) as name,
            sum(sl.qty - sl.refunded_qty)::int as units,
            sum((sl.qty - sl.refunded_qty) * sl.unit_price)::text as revenue
       from sale_lines sl join sales s on s.id = sl.sale_id
       left join products p on p.id = sl.product_id
      where s.status <> 'void' and s.created_at >= now() - interval '30 days'
        and (sl.qty - sl.refunded_qty) > 0
        and ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      group by sl.product_id, p.name_${safe}, sl.name_snapshot
      order by units desc limit 5`,
    [branchId],
  );

  const quick = ([
    ["pos", "nav_pos"],
    ["stock", "nav_stock"],
    ["availability", "nav_availability"],
    ["shifts", "nav_shifts"],
  ] as const);

  return (
    <>
      <PageHeader title={t(safe, "today_title")} subtitle={t(safe, "demo_notice")} />
      <nav className="mb-4 grid grid-cols-4 gap-2 sm:gap-3">
        {quick.map(([href, key], i) => (
          <Link key={href} href={`/${safe}/${href}`} className={`quick hue-${href} stagger-in`} style={{ "--i": i } as React.CSSProperties}>
            <span className="quick-icon"><Icon name={href} className="h-6 w-6" /></span>
            <span className="text-center text-[12px] font-semibold leading-tight sm:text-sm">{t(safe, key)}</span>
          </Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <Stat index={0} icon="reports" label={t(safe, "today_sales")} value={<MoneyValue amount={totals?.total ?? 0} locale={safe} />} hint={notCashOrCard(safe, totals)} tone="ok" />
        <Stat index={1} icon="sales" label={t(safe, "today_count")} value={Number(totals?.count ?? 0)} />
        <Stat index={2} icon="shifts" label={t(safe, "today_cash")} value={<MoneyValue amount={totals?.cash ?? 0} locale={safe} />} />
        <Stat index={3} icon="pos" label={t(safe, "today_card")} value={<MoneyValue amount={totals?.card ?? 0} locale={safe} />} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
        <section className="card card-pad lg:col-span-2">
          <h2 className="h2 mb-3">{t(safe, "sales_by_hour")}</h2>
          {hourly.length ? <HourColumns rows={hours} /> : <Empty text={t(safe, "empty_checked")} />}
        </section>
        <section className="card card-pad">
          <h2 className="h2 mb-3">{t(safe, "by_payment")}</h2>
          <ShareBars
            rows={[
              { label: t(safe, "today_cash"), value: Number(totals?.cash ?? 0), text: egp(totals?.cash ?? 0, safe) },
              { label: t(safe, "today_card"), value: Number(totals?.card ?? 0), text: egp(totals?.card ?? 0, safe) },
              { label: t(safe, "other_methods"), value: other, text: egp(other, safe) },
            ]}
          />
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section className="card card-pad">
          <h2 className="h2 mb-3">{t(safe, "recent_sales")}</h2>
          {recent.length ? (
            <>
            <ul className="divide-y divide-line sm:hidden">
              {recent.map((s: any) => (
                <li key={s.id}>
                  {/* The whole row is the target: a serial number on its own is a 34×16 box,
                      which is not a thumb target, and a cashier taps the row anyway. */}
                  <Link
                    href={`/${safe}/receipt/${s.id}`}
                    className="press-soft flex min-h-[44px] items-center justify-between gap-2 py-2 transition-colors hover:text-accent"
                  >
                    <span className="min-w-0">
                      <span className="block font-mono text-sm text-accent" dir="ltr">#{s.serial_no ?? "—"}</span>
                      <span className="block truncate text-[11px] text-muted">
                        {s.branch_ar} · <span dir="ltr">{fmtTime(s.created_at)}</span>
                        {s.created_offline ? <span className="ms-1 text-warn">· {t(safe, "offline_sale")}</span> : null}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-sm">{egp(s.total, safe)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
            <table className="table w-full">
              <tbody>
                {recent.map((s: any) => (
                  <tr key={s.id}>
                    <td className="w-12 text-xs">
                      <Link className="font-mono text-accent" href={`/${safe}/receipt/${s.id}`} dir="ltr">
                        #{s.serial_no ?? "—"}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-xs text-muted" dir="ltr">{fmtTime(s.created_at)}</td>
                    <td className="max-w-[140px] truncate text-muted">{s.branch_ar}</td>
                    <td className="text-end tabular-nums">{egp(s.total, safe)}</td>
                    <td className="w-8 text-end">
                      {s.created_offline ? <span className="badge-warn whitespace-nowrap text-[10px]">{t(safe, "offline_sale")}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            </>
          ) : <Empty text={t(safe, "empty_checked")} />}
        </section>

        <div className="space-y-4">
          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div><h2 className="h2">{safe === "ar" ? "الأصناف الأكثر مبيعًا" : "Top-selling products"}</h2>
                <p className="mt-0.5 text-[11px] text-muted">{safe === "ar" ? "آخر 30 يومًا" : "Last 30 days"}</p></div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent"><Icon name="products" /></span>
            </div>
            {popular.length ? <ShareBars rows={popular.map((p: any) => ({
              label: p.name, value: Number(p.units ?? 0), text: `${p.units} · ${egp(p.revenue ?? 0, safe)}`,
            }))} /> : <Empty text={t(safe, "empty_checked")} />}
          </section>
          <section id="expiry-alerts" className="card card-pad">
            <h2 className="h2 mb-2">{t(safe, "near_expiry_list")}</h2>
            {nearExpiry.length ? (
              <ul className="space-y-1.5 text-sm">
                {nearExpiry.map((r: any, i: number) => (
                  /* On a phone the date and the quantity get their own line: squeezed onto one
                     line with the name they wrap and the row reads as broken. */
                  <li key={i} className="flex flex-col gap-0.5 py-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span className="min-w-0 truncate">{r.name_ar} <span className="text-xs text-muted">· {r.batch_no}</span></span>
                    <span className={`shrink-0 whitespace-nowrap text-xs tabular-nums ${Number(r.days_left) < 30 ? "text-danger" : "text-warn"}`}>
                      <span dir="ltr" className="tabular-nums">{fmtDate(r.expiry_date)} · {r.qty_on_hand}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <Empty text={t(safe, "empty_checked")} />}
          </section>

          <section id="low-stock-alerts" className="card card-pad">
            <h2 className="h2 mb-2">{t(safe, "low_stock_list")}</h2>
            {lowStock.length ? (
              <ul className="space-y-1.5 text-sm">
                {lowStock.map((r: any, i: number) => (
                  <li key={i} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">{r.name_ar}</span>
                    <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-danger" dir="ltr">{r.stock} / {r.min_stock}</span>
                  </li>
                ))}
              </ul>
            ) : <Empty text={t(safe, "empty_checked")} />}
          </section>
        </div>
      </div>
    </>
  );
}
