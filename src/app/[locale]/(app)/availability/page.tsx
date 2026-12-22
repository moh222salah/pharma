import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { AvailabilityPanel } from "@/components/AvailabilityPanel";

export const dynamic = "force-dynamic";

export default async function AvailabilityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");

  const branches = await q<{ id: string; name_ar: string }>(
    `select id, name_ar from branches where active order by code`,
  );
  // A starting set so the screen is useful before anyone types: what is running low here.
  const lowHere = await q<any>(
    `select p.id, p.name_ar, p.sku,
            coalesce(sum(b.qty_on_hand) filter (where b.expiry_date >= current_date), 0)::int as total
       from products p
       left join batches b on b.product_id = p.id and b.branch_id = $1::uuid
      where p.active
      group by p.id, p.name_ar, p.sku
      having coalesce(sum(b.qty_on_hand) filter (where b.expiry_date >= current_date), 0) <= 5
      order by total asc, p.name_ar
      limit 8`,
    [user.branch_id],
  );

  return (
    <>
      <PageHeader title={t(safe, "availability_title")} subtitle={t(safe, "availability_sub")} />
      <AvailabilityPanel
        locale={safe}
        branches={branches}
        myBranch={user.branch_id ?? null}
        canTransfer={user.role === "owner" || user.role === "manager"}
        suggestions={lowHere}
      />
    </>
  );
}
