import { redirect } from "next/navigation";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { one } from "@/lib/db";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PosTerminal } from "@/components/PosTerminal";
import { RegisterSW } from "@/components/RegisterSW";
import { shopSettings } from "@/lib/shop-settings-server";
import { shopName } from "@/lib/shop-settings";
import { DIRECT_SALE_ROLES } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function PosPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "pos.view");
  let branchId = user.branch_id ?? user.active_branch_id ?? null;
  if (!branchId) {
    const row = await one<{ id: string }>(`select b.id from branches b left join settings s on s.key = 'main_branch' where b.active and not b.is_test order by (s.value #>> '{}' = b.id::text) desc nulls last, b.code limit 1`);
    branchId = row?.id ?? null;
  }
  if (!branchId) redirect(`/${safe}/today`);
  // The pharmacy's own name for the band, and the branch only when no name is stored yet.
  const branchRow = await one<{ name_ar: string; name_en: string }>(`select name_ar, name_en from branches where id = $1`, [branchId]);
  const branchLabel = (safe === "ar" ? branchRow?.name_ar : branchRow?.name_en) || branchRow?.name_ar || branchRow?.name_en || "—";
  const shopLabel = shopName((await shopSettings()).shop, safe, branchLabel);

  return (
    <>
      <RegisterSW />
      {/* The cashier hero band is this page's title: a second heading above it printed
          «الكاشير» twice and cost the shelf a third of a phone screen. */}
      <PosTerminal locale={safe} shopLabel={shopLabel} cashierName={user.name} branchId={branchId} seesStock={can(user, "stock.view")} canPickBatch={can(user, "pos.batch")} canPrescribe={can(user, "prescriptions.write")} canHold={can(user, "sales.hold")} canOpenShift={user.role === "cashier" || user.role === "pharmacist"} canDirectSale={can(user, "sales.direct") && DIRECT_SALE_ROLES.includes(user.role)} />
    </>
  );
}
