import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
import { ReturnPanel } from "@/components/ReturnPanel";

export const dynamic = "force-dynamic";

export default async function ReturnsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "returns.create");
  const branchId = user.role === "owner" ? null : user.branch_id;
  const sales = await q<any>(
    `select s.id, s.total::text, s.created_at, s.status, u.name as cashier
       from sales s left join users u on u.id = s.cashier_id
      where ($1::uuid is null or s.branch_id = $1::uuid) and s.status <> 'void'
      order by s.created_at desc limit 20`,
    [branchId],
  );
  const history = await q<any>(
    `select r.id, r.total::text, r.reason, r.created_at, u.name as user_name, s.id as sale_id
       from returns r left join users u on u.id = r.user_id join sales s on s.id = r.sale_id
      where ($1::uuid is null or r.branch_id = $1::uuid)
      order by r.created_at desc limit 20`,
    [branchId],
  );

  return (
    <>
      <PageHeader title={t(safe, "returns_title")} subtitle={t(safe, "find_sale")} />
      <ReturnPanel locale={safe} sales={sales} />
      <section className="card mt-4 overflow-hidden">
        <div className="border-b px-4 py-3 sm:px-5" style={{ borderColor: "var(--line)" }}>
          <h2 className="text-sm font-extrabold">{safe === "ar" ? "سجل عمليات الاسترجاع" : "Return history"}</h2>
          <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>{safe === "ar" ? "آخر 20 عملية استرجاع مسجلة" : "Latest 20 recorded return operations"}</p>
        </div>
        {history.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t(safe, "when")}</th><th>{t(safe, "invoice")}</th><th>{t(safe, "actor")}</th><th>{t(safe, "return_reason")}</th><th className="text-end">{t(safe, "refund_total")}</th></tr></thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-xs text-ink/60">{new Date(r.created_at).toLocaleString(safe === "ar" ? "ar-EG" : "en-GB")}</td>
                    <td className="font-mono text-xs">{r.sale_id.slice(0, 8)}</td>
                    <td>{r.user_name}</td>
                    <td className="text-ink/60">{r.reason ?? "—"}</td>
                    <td className="text-end tabular-nums font-semibold">{r.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="p-5"><Empty text={t(safe, "no_data")} /></div>}
      </section>
    </>
  );
}
