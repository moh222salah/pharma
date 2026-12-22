import { q, one } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { IntegrationPanel } from "@/components/IntegrationPanel";
import { channelMode } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");

  const channels = [];
  for (const channel of ["einvoice", "tracking"] as const) {
    const mode = await channelMode(channel);
    const counts = await q<{ status: string; n: number }>(
      `select status, count(*)::int as n from integration_queue where channel = $1 group by status`,
      [channel],
    );
    const by = Object.fromEntries(counts.map((c) => [c.status, c.n]));
    const latest = await q<any>(
      `select q.id, q.ref_id, q.status, q.attempts, q.last_error, q.external_id, q.created_at, q.sent_at,
              s.serial_no, s.total::text
         from integration_queue q
         left join sales s on s.id::text = q.ref_id
        where q.channel = $1
        order by q.created_at desc limit 20`,
      [channel],
    );
    const lastRun = await one<any>(
      `select mode, started_at, finished_at, sent, failed, note from integration_runs
        where channel = $1 order by started_at desc limit 1`,
      [channel],
    );
    channels.push({ channel, mode, queued: by.queued ?? 0, sent: by.sent ?? 0, failed: by.failed ?? 0, latest, lastRun });
  }

  return (
    <>
      <PageHeader title={t(safe, "integrations_title")} subtitle={t(safe, "integrations_sub")} />
      <IntegrationPanel locale={safe} initial={channels} canManage={can(user.role, "settings.manage")} />
      <section className="card card-pad mt-4">
        <h2 className="h2 mb-1">{t(safe, "exports_title")}</h2>
        <p className="mb-3 text-xs text-muted">{t(safe, "exports_hint")}</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn-ghost btn-sm" href="/api/export/audit" download>{t(safe, "export_audit")}</a>
          <a className="btn-ghost btn-sm" href="/api/export/regulatory" download>{t(safe, "export_regulatory")}</a>
        </div>
      </section>
    </>
  );
}
