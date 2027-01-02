import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { ShopSettingsPanel, type BranchRow } from "@/components/ShopSettingsPanel";
import { IdentityPanel } from "@/components/IdentityPanel";
import { ShopProfilePanel } from "@/components/ShopProfilePanel";
import { profileFrom } from "@/lib/shop-profile";
import { DataPanel } from "@/components/DataPanel";
import { BackupPanel } from "@/components/BackupPanel";
import { printablePhone } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "settings.manage");

  const shop = await shopSettings();
  const profileRow = await q<{ value: unknown }>(`select value from settings where key = 'shop_profile'`);
  const profile = profileFrom(profileRow[0]?.value);
  const rows = await q<Omit<BranchRow, "phone_prints">>(
    `select id, code, name_ar, name_en, address, phone from branches where active and not is_test order by sort_index, code`,
  );
  const branches: BranchRow[] = rows.map((b) => ({ ...b, phone_prints: printablePhone(b.phone) !== null }));
  const activeBranchId = user.role === "owner" ? user.active_branch_id ?? null : user.branch_id ?? null;

  return (
    <>
      <PageHeader title={t(safe, "settings_title")} subtitle={t(safe, "settings_sub")} />
      <ShopProfilePanel locale={safe} initial={profile} />
      <div className="mb-4">
        <IdentityPanel locale={safe} initialShop={shop.shop} initialAccent={shop.theme.accent} />
      </div>
      <DataPanel locale={safe} />
      {user.role === "owner" ? <BackupPanel locale={safe} /> : null}
      <ShopSettingsPanel
        locale={safe}
        initialReceipt={shop.receipt}
        initialLanding={shop.cashierLanding}
        branches={branches}
        canEditBranches={user.role === "owner"}
        activeBranchId={activeBranchId}
      />
    </>
  );
}
