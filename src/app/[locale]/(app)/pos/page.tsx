import { redirect } from "next/navigation";
import { requirePage } from "@/lib/guard";
import { one } from "@/lib/db";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { PosTerminal } from "@/components/PosTerminal";
import { RegisterSW } from "@/components/RegisterSW";

export const dynamic = "force-dynamic";

export default async function PosPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "pos.sell");
  let branchId = user.branch_id;
  if (!branchId) {
    const row = await one<{ id: string }>(`select id from branches where active order by code limit 1`);
    branchId = row?.id ?? null;
  }
  if (!branchId) redirect(`/${safe}/today`);

  return (
    <>
      <RegisterSW />
      <PageHeader title={t(safe, "nav_pos")} subtitle={t(safe, "fefo_note")} variant="plain" />
      <PosTerminal locale={safe} cashierName={user.name} branchId={branchId} />
    </>
  );
}
