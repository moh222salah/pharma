import { q } from "@/lib/db";
import { actionLabel, anyLabel, roleLabel } from "@/lib/labels";
import { ListTools } from "@/components/ListTools";
import { fmtDateTime } from "@/lib/dates";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AuditPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  await requirePage(safe, "audit.read");
  const rows = await q(
    `select actor_name, role, action, entity, entity_id, summary, ip, created_at
       from audit_log order by created_at desc limit 200`,
  );
  return (
    <>
      <PageHeader title={t(safe, "audit_title")} subtitle={t(safe, "when") + " · " + t(safe, "actor")} />
            <ListTools target="audit" placeholder={t(safe, "search_placeholder")} locale={safe} />
<div className="card overflow-hidden">
        {rows.length ? (
          <table data-table="audit" className="table">
            <thead><tr><th>{t(safe, "when")}</th><th>{t(safe, "actor")}</th><th>{t(safe, "role")}</th><th>{t(safe, "action")}</th><th>—</th></tr></thead>
            <tbody>
              {rows.map((r: any, i: number) => (
                <tr key={i} data-row>
                  <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.created_at)}</td>
                  <td>{r.actor_name}</td>
                  <td className="text-xs text-muted">{r.role ? roleLabel(safe, r.role) : "—"}</td>
                  <td className="text-xs">
                    {actionLabel(safe, r.action)}
                    {r.entity_id ? <span className="ms-1.5 font-mono text-[11px] text-muted">#{String(r.entity_id).slice(0, 8)}</span> : null}
                  </td>
                  <td className="text-xs text-muted">
                    <details>
                      <summary className="cursor-pointer text-[11px]">{t(safe, "details_full")}</summary>
                      <div className="mt-1 space-y-0.5 break-all">{anyLabel(safe, r.summary)}</div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>
    </>
  );
}
