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
      <div className="card overflow-hidden">
        {rows.length ? (
          <table className="table">
            <thead><tr><th>{t(safe, "when")}</th><th>{t(safe, "actor")}</th><th>{t(safe, "role")}</th><th>{t(safe, "action")}</th><th>—</th></tr></thead>
            <tbody>
              {rows.map((r: any, i: number) => (
                <tr key={i}>
                  <td className="whitespace-nowrap text-xs text-ink/55">{new Date(r.created_at).toLocaleString(safe === "ar" ? "ar-EG" : "en-GB")}</td>
                  <td>{r.actor_name}</td>
                  <td className="text-xs text-ink/50">{r.role ?? "—"}</td>
                  <td className="font-mono text-xs">{r.action}</td>
                  <td className="text-xs text-ink/60">{r.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "no_data")} /></div>}
      </div>
    </>
  );
}
