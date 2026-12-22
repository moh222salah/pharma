import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { TransferPanel } from "@/components/TransferPanel";

export const dynamic = "force-dynamic";

export default async function TransfersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "transfers.create");

  const branches = await q<{ id: string; name_ar: string; name_en: string }>(
    `select id, name_ar, name_en from branches where active order by code`,
  );
  const fromBranch = user.branch_id ?? branches[0]?.id;
  const stock = await q<any>(
    `select b.id as batch_id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand,
            p.name_ar, p.name_en, p.sku
       from batches b join products p on p.id = b.product_id
      where b.branch_id = $1::uuid and b.qty_on_hand > 0 and b.expiry_date >= current_date
      order by p.name_ar, b.expiry_date`,
    [fromBranch],
  );
  const transfers = await q<any>(
    `select t.id, t.number, t.status, t.sent_at, t.received_at, t.discrepancy, t.to_branch,
            fb.name_ar as from_ar, fb.name_en as from_en, tb.name_ar as to_ar, tb.name_en as to_en,
            (select coalesce(sum(l.qty),0)::int from transfer_lines l where l.transfer_id = t.id) as qty
       from transfers t join branches fb on fb.id = t.from_branch join branches tb on tb.id = t.to_branch
      where ($1::uuid is null or t.from_branch = $1::uuid or t.to_branch = $1::uuid)
      order by t.sent_at desc limit 40`,
    [user.role === "owner" ? null : user.branch_id],
  );

  return (
    <>
      <PageHeader title={t(safe, "transfers_title")} subtitle={t(safe, "receive_transfer")} />
      <TransferPanel
        locale={safe}
        branches={branches}
        stock={stock}
        transfers={transfers}
        defaultFrom={fromBranch ?? ""}
        myBranch={user.branch_id ?? null}
        isOwner={user.role === "owner"}
      />
    </>
  );
}
