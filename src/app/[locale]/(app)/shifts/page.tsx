import { q } from "@/lib/db";
import { requireUser } from "@/lib/api";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
import { egp } from "@/lib/money";
import { ShiftPanel } from "@/components/ShiftPanel";

export const dynamic = "force-dynamic";

export default async function ShiftsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requireUser();
  const current = await q<any>(
    `select s.id, s.opening_cash::text, s.opened_at, b.name_ar as branch_ar, b.name_en as branch_en
       from shifts s join branches b on b.id = s.branch_id
      where s.user_id = $1 and s.status = 'open'`,
    [user.id],
  );
  const history = await q<any>(
    `select s.id, s.opening_cash::text, s.counted_cash::text, s.expected_cash::text, s.variance::text,
            s.opened_at, s.closed_at, s.status, u.name as user_name, b.name_ar as branch_ar, b.name_en as branch_en
       from shifts s join users u on u.id = s.user_id join branches b on b.id = s.branch_id
      where ($1::uuid is null or s.branch_id = $1::uuid)
      order by s.opened_at desc limit 30`,
    [user.role === "owner" ? null : user.branch_id],
  );

  return (
    <>
      <PageHeader title={t(safe, "nav_shifts")} subtitle={`${t(safe, "expected_cash")} · ${t(safe, "variance")}`} />
      <ShiftPanel locale={safe} openShiftId={current[0]?.id ?? null} openingCash={current[0]?.opening_cash ?? "0"} />
      <section className="card card-pad mt-4">
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{t(safe, "nav_shifts")}</h2><span className="badge-muted">{history.length}</span></div>
        <div className="table-wrap">
        {history.length ? (
          <table className="table min-w-[720px]">
            <thead>
              <tr>
                <th>{t(safe, "when")}</th><th>{t(safe, "actor")}</th><th>{t(safe, "branch")}</th>
                <th className="text-end">{t(safe, "opening_cash")}</th><th className="text-end">{t(safe, "expected_cash")}</th>
                <th className="text-end">{t(safe, "counted_cash")}</th><th className="text-end">{t(safe, "variance")}</th>
                <th>{t(safe, "status")}</th>
              </tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap text-xs text-ink/60">{new Date(s.opened_at).toLocaleString(safe === "ar" ? "ar-EG" : "en-GB")}</td>
                  <td>{s.user_name}</td>
                  <td className="text-ink/60">{safe === "ar" ? s.branch_ar : s.branch_en}</td>
                  <td className="text-end tabular-nums">{egp(s.opening_cash, safe)}</td>
                  <td className="text-end tabular-nums">{s.expected_cash ? egp(s.expected_cash, safe) : "—"}</td>
                  <td className="text-end tabular-nums">{s.counted_cash ? egp(s.counted_cash, safe) : "—"}</td>
                  <td className={`text-end tabular-nums ${Number(s.variance) < 0 ? "text-red-600" : Number(s.variance) > 0 ? "text-amber-600" : ""}`}>
                    {s.variance ? egp(s.variance, safe) : "—"}
                  </td>
                  <td>{s.status === "open" ? <span className="badge-ok">{t(safe, "shift_open")}</span> : <span className="badge-muted">{t(safe, "shift_closed")}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "no_data")} /></div>}
        </div>
      </section>
    </>
  );
}
