import { q } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { ListTools } from "@/components/ListTools";
import { PageHeader, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

/**
 * The controlled register: one row per dispense of a controlled or narcotic item, with who
 * dispensed it, to whom, against which prescription. This is the control the pharmacist role
 * relies on when `controlled_requires_approval` is off — the dispense does not wait, it is
 * written down and the owner can read it here.
 */
export default async function ControlledPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "controlled.register");
  const rows = await q(
    `select r.dispensed_at, r.qty, r.schedule, p.name_ar, p.sku, u.name as dispensed_by,
            r.patient_name, r.prescriber, r.prescription_no, b.name_ar as branch_ar, s.serial_no
       from controlled_register r
       join products p on p.id = r.product_id
       join branches b on b.id = r.branch_id
       left join users u on u.id = r.dispensed_by
       left join sales s on s.id = r.sale_id
      where ($1::uuid is null or r.branch_id = $1::uuid)
      order by r.dispensed_at desc
      limit 200`,
    [user.role === "owner" ? null : user.branch_id],
  );
  return (
    <>
      <PageHeader title={t(safe, "controlled_title")} subtitle={t(safe, "controlled_sub")} />
      <ListTools target="controlled" placeholder={t(safe, "search_placeholder")} locale={safe} />
      <section className="card mt-3 overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table data-table="controlled" className="table min-w-[760px]">
              <thead>
                <tr>
                  <th>{t(safe, "when")}</th><th>{t(safe, "name_ar")}</th><th>{t(safe, "controlled_schedule")}</th>
                  <th className="text-end">{t(safe, "qty")}</th><th>{t(safe, "patient")}</th>
                  <th>{t(safe, "doctor_name")}</th><th>{t(safe, "prescription_no")}</th><th>{t(safe, "dispensed_by")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any, i: number) => (
                  <tr key={i} data-row>
                    <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.dispensed_at)}</td>
                    <td>
                      <div className="font-medium leading-snug">{r.name_ar}</div>
                      <div className="font-mono text-[11px] text-muted">{r.sku}</div>
                    </td>
                    <td className="text-xs">{r.schedule === "narcotic" ? t(safe, "narcotic") : t(safe, "controlled")}</td>
                    <td className="text-end tabular-nums">{r.qty}</td>
                    <td className="text-xs">{r.patient_name || "—"}</td>
                    <td className="text-xs">{r.prescriber || "—"}</td>
                    <td className="text-xs">{r.prescription_no || "—"}</td>
                    <td className="text-xs text-muted">{r.dispensed_by || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty text={t(safe, "controlled_empty")} />}
      </section>
    </>
  );
}
