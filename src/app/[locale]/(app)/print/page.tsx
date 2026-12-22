import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { PrintQueue } from "@/components/PrintQueue";

export const dynamic = "force-dynamic";

export default async function PrintPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "print.manage");
  const branchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id;

  const jobs = await q<any>(
    `select j.id, j.kind, j.ref_type, j.ref_id, j.status, j.attempts, j.reason, j.created_at, j.printed_at,
            length(j.payload) as payload_len, j.queue_no, s.serial_no as sale_serial,
            b.name_ar as branch_ar, u.name as created_by_name
       from print_jobs j join branches b on b.id = j.branch_id
       left join users u on u.id = j.created_by
       left join sales s on j.ref_type = 'sale' and s.id::text = j.ref_id
      where ($1::uuid is null or j.branch_id = $1::uuid)
      order by j.created_at desc limit 100`,
    [branchId],
  );
  const counts = await q<any>(
    `select status, count(*)::int as n from print_jobs
      where ($1::uuid is null or branch_id = $1::uuid) group by status`,
    [branchId],
  );

  return (
    <>
      <PageHeader
        title={t(safe, "print_queue_title")}
        subtitle={counts.map((c) => `${t(safe, `job_${c.status}` as any)}: ${c.n}`).join(" · ")}
      />
      <PrintQueue locale={safe} jobs={jobs} branchId={user.branch_id ?? ""} />
    </>
  );
}
