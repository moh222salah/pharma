import Link from "next/link";
import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { fmtDateTime } from "@/lib/dates";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
import { ReturnPanel } from "@/components/ReturnPanel";
import { egp, num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ReturnsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "returns.create");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;
  const sales = await q<any>(
    `select s.id, s.receipt_no, s.serial_no, s.total::text, s.created_at, s.status, u.name as cashier
       from sales s left join users u on u.id = s.cashier_id
      where ($1::uuid is null or s.branch_id = $1::uuid) and s.status <> 'void'
      order by s.created_at desc limit 20`,
    [branchId],
  );
  const history = await q<any>(
    `select r.id, r.total::text, r.reason, r.created_at, r.voided_at, u.name as user_name, s.id as sale_id, s.receipt_no, s.serial_no
       from returns r left join users u on u.id = r.user_id join sales s on s.id = r.sale_id
       join branches b on b.id = r.branch_id and not b.is_test
      where ($1::uuid is null or r.branch_id = $1::uuid) and r.voided_at is null
      order by r.created_at desc limit 20`,
    [branchId],
  );

  // A retired return keeps its row and its reason; it sits behind a fold, not in the day's list.
  const retired = await q<any>(
    `select r.id, r.total::text, r.reason, r.void_reason, r.created_at, u.name as user_name, s.id as sale_id,
            count(*) over ()::int as total_retired
       from returns r left join users u on u.id = r.user_id join sales s on s.id = r.sale_id
       join branches b on b.id = r.branch_id and not b.is_test
      where ($1::uuid is null or r.branch_id = $1::uuid) and r.voided_at is not null
      order by r.created_at desc limit 20`,
    [branchId],
  );

  return (
    <>
      <PageHeader title={t(safe, "returns_title")} subtitle={t(safe, "find_sale")} />
      <ReturnPanel locale={safe} sales={sales} />
      <div className="card mt-4 overflow-hidden">
        {/* With no returns at all the empty state says it; a filter that also reports
            "no results" would be saying the same thing twice. */}
        {history.length ? (
          <div className="border-b border-line p-3">
            <ListTools target="returns" placeholder={t(safe, "search_placeholder")} locale={safe} />
          </div>
        ) : null}
      {history.length ? (
          <div className="overflow-x-auto">
          <table data-table="returns" className="table">
            <thead><tr><th>{t(safe, "when")}</th><th>{t(safe, "invoice")}</th><th>{t(safe, "actor")}</th><th>{t(safe, "return_reason")}</th><th className="text-end">{t(safe, "refund_total")}</th></tr></thead>
            <tbody>
              {history.map((r) => (
                <tr key={r.id} data-row>
                  <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.created_at)}</td>
                  <td className="font-mono text-xs" dir="ltr">{r.receipt_no ?? `#${r.serial_no ?? r.sale_id.slice(0, 8)}`}</td>
                  <td>{r.user_name}</td>
                  <td className="text-muted">{r.reason ?? "—"}</td>
                  <td className="text-end tabular-nums">
                    <span className={r.voided_at ? "text-muted line-through" : ""}>{r.total}</span>
                    {r.voided_at ? <span className="badge-muted ms-1">{t(safe, "voided")}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
      ) : (
          <Empty
            text={t(safe, "no_live_returns")}
            action={<Link className="btn-primary" href={`/${safe}/pos`}>{t(safe, "nav_pos")}</Link>}
          />
      )}
      </div>
      {retired.length ? (
        <details className="card card-pad mt-3 text-sm">
          <summary className="cursor-pointer text-xs text-muted">
            {t(safe, "voided_returns")} · {num(retired[0]?.total_retired ?? retired.length, safe)}
            {Number(retired[0]?.total_retired ?? 0) > retired.length
              ? ` · ${t(safe, "showing_of")} ${num(retired.length, safe)}`
              : ""}
          </summary>
          <ul className="mt-3 divide-y divide-line">
            {retired.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 text-xs text-muted">{fmtDateTime(r.created_at)}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted">{r.void_reason ?? r.reason ?? "—"}</span>
                <span className="text-xs tabular-nums text-muted line-through">{egp(r.total, safe)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
