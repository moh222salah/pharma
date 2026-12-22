import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { fmtDateTime } from "@/lib/dates";
import { requireUser } from "@/lib/api";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp, num } from "@/lib/money";
import { ShiftPanel } from "@/components/ShiftPanel";

export const dynamic = "force-dynamic";

export default async function ShiftsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requireUser();
  const current = await q<any>(
    `select s.id, s.opening_cash::text, s.opened_at, b.name_ar as branch_ar
       from shifts s join branches b on b.id = s.branch_id
      where s.user_id = $1 and s.status = 'open' and s.voided_at is null`,
    [user.id],
  );
  const history = await q<any>(
    `select s.id, s.opening_cash::text, s.counted_cash::text, s.expected_cash::text, s.variance::text,
            s.opened_at, s.closed_at, s.status, u.name as user_name, b.name_ar as branch_ar
       from shifts s join users u on u.id = s.user_id join branches b on b.id = s.branch_id and not b.is_test
      where ($1::uuid is null or s.branch_id = $1::uuid) and s.voided_at is null
      order by s.opened_at desc limit 30`,
    [user.role === "owner" ? user.active_branch_id ?? null : user.branch_id],
  );

  // The drawer's own figures, from the same rows the table draws. A variance is counted
  // cash minus expected cash, and the note says which way it points.
  const openCount = history.filter((s) => s.status === "open").length;
  const closedCount = history.filter((s) => s.status !== "open").length;
  // Only counted shifts have a variance; an open shift has none, and summing it as 0 made the
  // KPI say 0.00 while the row said "—".
  const counted = history.filter((s) => s.variance !== null && s.variance !== undefined);
  const varianceTotal = counted.reduce((sum, s) => sum + Number(s.variance ?? 0), 0);
  const otherOpenRow = current[0] ? null : history.find((s) => s.status === "open");

  return (
    <>
      <PageHeader title={t(safe, "nav_shifts")} subtitle={t(safe, "shifts_sub")} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "shift_open")} value={num(openCount, safe)} index={0} icon="shifts" />
        <Stat label={t(safe, "shift_closed")} value={num(closedCount, safe)} index={1} />
        <Stat label={t(safe, "variance")} value={counted.length ? egp(varianceTotal, safe) : "—"}
              hint={`${t(safe, "counted_cash")} − ${t(safe, "expected_cash")}`}
              tone={varianceTotal < 0 ? "bad" : varianceTotal > 0 ? "warn" : "ok"} index={2} />
        <Stat label={t(safe, "shown_total")} value={num(history.length, safe)} index={3} />
      </div>
      <ShiftPanel locale={safe} openShiftId={current[0]?.id ?? null} openingCash={current[0]?.opening_cash ?? "0"}
        otherOpen={otherOpenRow ? { name: otherOpenRow.user_name, branch: otherOpenRow.branch_ar } : null} />
      <div className="card mb-3 p-3">
        <ListTools target="shifts" placeholder={t(safe, "search_placeholder")} locale={safe} />
      </div>
<div className="card mt-4 hidden overflow-x-auto md:block">
        {history.length ? (
          <table data-table="shifts" className="table min-w-[720px]">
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
                <tr key={s.id} data-row>
                  <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(s.opened_at)}</td>
                  <td>{s.user_name}</td>
                  <td className="text-muted">{s.branch_ar}</td>
                  <td className="text-end tabular-nums">{egp(s.opening_cash, safe)}</td>
                  <td className="text-end tabular-nums">{s.expected_cash ? egp(s.expected_cash, safe) : "—"}</td>
                  <td className="text-end tabular-nums">{s.counted_cash ? egp(s.counted_cash, safe) : "—"}</td>
                  <td className={`text-end tabular-nums ${Number(s.variance) < 0 ? "text-danger" : Number(s.variance) > 0 ? "text-warn" : ""}`}>
                    {s.variance ? egp(s.variance, safe) : "—"}
                  </td>
                  <td>{s.status === "open" ? <span className="badge-ok">{t(safe, "shift_open")}</span> : <span className="badge-muted">{t(safe, "shift_closed")}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>

      <div className="mt-3 space-y-2 md:hidden" data-list="shifts">
        {history.map((s) => (
          <div key={s.id} data-row className="card press-soft p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-medium">{s.user_name}</div>
                <div className="mt-0.5 text-[11px] text-muted">{s.branch_ar} · {fmtDateTime(s.opened_at)}</div>
              </div>
              {s.status === "open"
                ? <span className="badge-ok shrink-0">{t(safe, "shift_open")}</span>
                : <span className="badge-muted shrink-0">{t(safe, "shift_closed")}</span>}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <div><div className="text-muted">{t(safe, "opening_cash")}</div><div className="font-semibold tabular-nums">{egp(s.opening_cash, safe)}</div></div>
              <div><div className="text-muted">{t(safe, "expected_cash")}</div><div className="font-semibold tabular-nums">{s.expected_cash ? egp(s.expected_cash, safe) : "—"}</div></div>
              <div><div className="text-muted">{t(safe, "counted_cash")}</div><div className="font-semibold tabular-nums">{s.counted_cash ? egp(s.counted_cash, safe) : "—"}</div></div>
              <div>
                <div className="text-muted">{t(safe, "variance")}</div>
                <div className={`font-semibold tabular-nums ${Number(s.variance) < 0 ? "text-danger" : Number(s.variance) > 0 ? "text-warn" : ""}`}>
                  {s.variance ? egp(s.variance, safe) : "—"}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
