import { q } from "@/lib/db";
import { can } from "@/lib/rbac";
import { requirePage } from "@/lib/guard";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Stat } from "@/components/ui";
import { PurchasePanel } from "@/components/PurchasePanel";
import { num } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function PurchasesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "purchases.view");

  const suppliers = await q<{ id: string; name: string }>(`select id, name from suppliers where active order by name`);
  const products = await q<{ id: string; name_ar: string; sku: string }>(`select id, name_ar, sku from products where active order by name_ar`);
  const branches = await q<{ id: string; name_ar: string }>(`select id, name_ar from branches where active and not is_test order by sort_index, code`);
  const purchases = await q<any>(
    `select p.id, p.number, p.invoice_no, p.status, p.created_at, p.notes, s.name as supplier, b.name_ar as branch_ar,
            (select coalesce(sum(l.qty_ordered),0)::int from purchase_lines l where l.purchase_id = p.id) as ordered,
            (select coalesce(sum(l.qty_received),0)::int from purchase_lines l where l.purchase_id = p.id) as received
       from purchases p left join suppliers s on s.id = p.supplier_id join branches b on b.id = p.branch_id
      where ($1::uuid is null or p.branch_id = $1::uuid)
        and not b.is_test and p.voided_at is null and (s.id is null or s.active)
      order by p.created_at desc limit 40`,
    [user.role === "owner" ? user.active_branch_id ?? null : user.branch_id],
  );
  const shortages = await q<any>(
    `select p.name_ar, p.min_stock, coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)),0)::int as stock
       from products p left join batches b on b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)
      where p.active group by p.id having coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)),0) <= p.min_stock
      order by stock asc limit 12`,
    [user.role === "owner" ? user.active_branch_id ?? null : user.branch_id],
  );

  // Ordered and received are counted from the rows the list shows, side by side, so a
  // shortfall is visible without opening a single order.
  const ordered = purchases.reduce((sum, p) => sum + Number(p.ordered ?? 0), 0);
  const received = purchases.reduce((sum, p) => sum + Number(p.received ?? 0), 0);

  return (
    <>
      <PageHeader title={t(safe, "purchases_title")} subtitle={t(safe, "low_stock_list")} />
      <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "purchase_orders")} value={num(purchases.length, safe)} hint={t(safe, "shown_total")} icon="purchases" index={0} />
        <Stat label={t(safe, "order_qty")} value={num(ordered, safe)} hint={`${t(safe, "received_qty")} ${num(received, safe)}`}
              tone={received < ordered ? "warn" : "ok"} index={1} />
        <Stat label={t(safe, "low_stock_list")} value={num(shortages.length, safe)} tone={shortages.length ? "warn" : "ok"} index={2} />
        <Stat label={t(safe, "suppliers")} value={num(suppliers.length, safe)} icon="customers" index={3} />
      </div>
      <PurchasePanel
        locale={safe}
        suppliers={suppliers}
        products={products}
        branches={branches}
        purchases={purchases}
        shortages={shortages}
        defaultBranch={user.branch_id ?? user.active_branch_id ?? branches[0]?.id ?? ""}
        isOwner={user.role === "owner"}
        canManage={can(user, "purchases.manage")}
      />
    </>
  );
}
