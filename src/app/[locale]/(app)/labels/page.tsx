import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { LabelSheet } from "@/components/LabelSheet";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function LabelsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");
  const rows = await q<any>(
    `select b.id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand,
            p.name_ar, p.name_en, p.sku, p.barcode, p.label_note,
            coalesce((select pp.price::text from product_prices pp where pp.product_id = p.id and pp.branch_id = b.branch_id), '0') as price
       from batches b join products p on p.id = b.product_id
       join branches br on br.id = b.branch_id and not br.is_test
      where b.qty_on_hand > 0 and ($1::uuid is null or b.branch_id = $1::uuid)
      order by b.expiry_date asc limit 200`,
    [user.role === "owner" ? user.active_branch_id ?? null : user.branch_id],
  );
  const labels = rows.map((r) => ({
    id: r.id,
    product: safe === "ar" ? r.name_ar : r.name_en,
    code: r.barcode || r.sku,
    price: Number(r.price ?? 0),
    expiry: r.expiry_date,
    batch: r.batch_no,
    note: r.label_note,
  }));

  const soon = labels.filter((l) => {
    const days = (new Date(l.expiry).getTime() - Date.now()) / 86400000;
    return days <= 90;
  });
  const items = new Set(labels.map((l) => l.code));

  return (
    <>
      <PageHeader title={t(safe, "nav_labels")} subtitle={t(safe, "fefo_note")} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "nav_labels")} value={num(labels.length, safe)} icon="stock" index={0} />
        <Stat label={t(safe, "products_title")} value={num(items.size, safe)} index={1} />
        <Stat label={t(safe, "near_expiry")} value={num(soon.length, safe)} tone={soon.length ? "warn" : "ok"} index={2} />
        <Stat label={t(safe, "batch_no")} value={num(new Set(labels.map((l) => l.batch)).size, safe)} index={3} />
      </div>
      <LabelSheet locale={safe} labels={labels} />
    </>
  );
}
