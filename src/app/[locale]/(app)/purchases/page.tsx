import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { PurchasePanel } from "@/components/PurchasePanel";

export const dynamic = "force-dynamic";

export default async function PurchasesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "purchases.manage");

  const suppliers = await q<{ id: string; name: string }>(`select id, name from suppliers where active order by name`);
  const products = await q<{ id: string; name_ar: string; name_en: string; sku: string }>(`select id, name_ar, name_en, sku from products where active order by name_ar`);
  const branches = await q<{ id: string; name_ar: string; name_en: string }>(`select id, name_ar, name_en from branches where active order by code`);
  const purchases = await q<any>(
    `select p.id, p.number, p.invoice_no, p.status, p.created_at, s.name as supplier, b.name_ar as branch_ar, b.name_en as branch_en,
            (select coalesce(sum(l.qty_ordered),0)::int from purchase_lines l where l.purchase_id = p.id) as ordered,
            (select coalesce(sum(l.qty_received),0)::int from purchase_lines l where l.purchase_id = p.id) as received
       from purchases p left join suppliers s on s.id = p.supplier_id join branches b on b.id = p.branch_id
      where ($1::uuid is null or p.branch_id = $1::uuid)
      order by p.created_at desc limit 40`,
    [user.role === "owner" ? null : user.branch_id],
  );
  const shortages = await q<any>(
    `select p.name_ar, p.name_en, p.min_stock, coalesce(sum(b.qty_on_hand) filter (where b.expiry_date >= current_date),0)::int as stock
       from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
      where p.active group by p.id having coalesce(sum(b.qty_on_hand) filter (where b.expiry_date >= current_date),0) <= p.min_stock
      order by stock asc limit 12`,
    [user.role === "owner" ? null : user.branch_id],
  );

  return (
    <>
      <PageHeader title={t(safe, "purchases_title")} subtitle={t(safe, "low_stock_list")} />
      <PurchasePanel
        locale={safe}
        suppliers={suppliers}
        products={products}
        branches={branches}
        purchases={purchases}
        shortages={shortages}
        defaultBranch={user.branch_id ?? branches[0]?.id ?? ""}
        isOwner={user.role === "owner"}
      />
    </>
  );
}
