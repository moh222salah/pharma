import { q } from "@/lib/db";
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
      <div className="card table-wrap overflow-hidden">
        {rows.length ? (
          <table className="table min-w-[920px]">
            <thead><tr><th>{t(safe, "when")}</th><th>{t(safe, "actor")}</th><th>{t(safe, "role")}</th><th>{t(safe, "action")}</th><th>{t(safe, "action")} · {safe === "ar" ? "الكيان" : "Entity"}</th><th>—</th></tr></thead>
            <tbody>
              {rows.map((r: any, i: number) => (
                <tr key={i}>
                  <td className="whitespace-nowrap text-xs text-ink/55">{new Date(r.created_at).toLocaleString(safe === "ar" ? "ar-EG" : "en-GB")}</td>
                  <td>{r.actor_name}</td>
                  <td className="text-xs text-ink/50">{r.role ?? "—"}</td>
                  <td className="font-mono text-xs" dir="ltr">{r.action}</td>
                  <td className="text-xs"><span className="font-medium">{r.entity ?? "—"}</span>{r.entity_id ? <div className="mt-1 max-w-40 truncate font-mono text-[10px] text-ink/45" dir="ltr" title={r.entity_id}>{r.entity_id}</div> : null}{r.ip ? <div className="mt-1 font-mono text-[10px] text-ink/40" dir="ltr">{r.ip}</div> : null}</td>
                  <td className="max-w-sm text-xs text-ink/60">{r.summary ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "no_data")} /></div>}
      </div>
    </>
  );
}
