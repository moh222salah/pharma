import Link from "next/link";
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
    `select s.id, s.total::text, s.status, s.created_at, s.created_offline, u.name as cashier, b.name_ar as branch_ar, b.name_en as branch_en,
            (select count(*)::int from sale_lines sl where sl.sale_id = s.id) as lines
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
      order by s.created_at desc limit 100`,
    [branchId],
  );

  return (
    <>
      <PageHeader
        title={t(safe, "sales_title")}
        subtitle={safe === "ar" ? "آخر 100 فاتورة مسجلة — اختر رقم الفاتورة لعرض الإيصال." : "Latest 100 recorded receipts — select a receipt number to open it."}
      />
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <div>
            <h2 className="text-sm font-extrabold">{safe === "ar" ? "سجل الفواتير" : "Receipt register"}</h2>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>{safe === "ar" ? "مرتبة من الأحدث إلى الأقدم" : "Sorted newest to oldest"}</p>
          </div>
          <span className="rounded-full px-3 py-1.5 text-xs font-bold tabular-nums" style={{ background: "var(--brand-soft)", color: "var(--brand-strong)" }}>
            {sales.length} {safe === "ar" ? "فاتورة معروضة" : "receipts shown"}
          </span>
        </div>
        <div className="table-wrap">
          {sales.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>{t(safe, "invoice")}</th>
                  <th>{t(safe, "time")}</th>
                  <th>{t(safe, "branch")}</th>
                  <th>{t(safe, "cashier")}</th>
                  <th>{t(safe, "qty")}</th>
                  <th>{t(safe, "status")}</th>
                  <th className="text-end">{t(safe, "total")}</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s: any) => (
                  <tr key={s.id}>
                    <td><Link className="rounded-md font-mono text-xs font-bold text-teal-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={`/${safe}/receipt/${s.id}`}>{s.id.slice(0, 8)}</Link></td>
                    <td className="whitespace-nowrap text-xs text-ink/60">{new Date(s.created_at).toLocaleString(safe === "ar" ? "ar-EG" : "en-GB")}</td>
                    <td>{safe === "ar" ? s.branch_ar : s.branch_en}</td>
                    <td className="text-ink/60">{s.cashier}</td>
                    <td className="tabular-nums">{s.lines}</td>
                    <td>
                      <span className={s.status === "completed" ? "badge-ok" : s.status === "void" ? "badge-bad" : "badge-warn"}>
                        {t(safe, `status_${s.status}` as any)}
                      </span>
                      {s.created_offline ? <span className="badge-muted ms-1">{t(safe, "offline_sale")}</span> : null}
                    </td>
                    <td className="text-end tabular-nums font-semibold">{egp(s.total, safe)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="p-6"><Empty text={t(safe, "no_data")} /></div>}
        </div>
      </div>
    </>
  );
}
