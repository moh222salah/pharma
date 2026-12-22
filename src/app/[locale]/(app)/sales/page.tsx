import Link from "next/link";
import { ListTools } from "@/components/ListTools";
import { fmtDateTime } from "@/lib/dates";
import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
import { egp } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function SalesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "pos.sell");
  const branchId = user.role === "owner" ? null : user.branch_id;
  const sales = await q(
    `select s.id, s.serial_no, s.total::text, s.status, s.created_at, s.created_offline, u.name as cashier, b.name_ar as branch_ar,
            (select count(*)::int from sale_lines sl where sl.sale_id = s.id) as lines
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
        and not exists (select 1 from branches tb where tb.id = s.branch_id and tb.is_test)
      order by s.created_at desc limit 100`,
    [branchId],
  );

  return (
    <>
      <PageHeader title={t(safe, "sales_title")} />
            <ListTools target="sales" placeholder={t(safe, "search_placeholder")} locale={safe} />
<div className="card overflow-hidden">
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
                  <td><Link className="font-mono text-xs text-accent" href={`/${safe}/receipt/${s.id}`} dir="ltr">#{s.serial_no ?? "—"}</Link></td>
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
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>
    </>
  );
}
