import { CatalogueCard } from "@/components/CatalogueCard";
import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp, num } from "@/lib/money";
import { ProductForm } from "@/components/ProductForm";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");
  // Owners can compare every live branch; branch-scoped users only see their authorized branch.
  const branchScope = user.role === "owner"
    ? null
    : (user.active_branch_id ?? user.branch_id ?? "00000000-0000-0000-0000-000000000000");
  const branches = await q<{ id: string; code: string; name_ar: string; name_en: string }>(
    `select id, code, name_ar, name_en from branches
      where active and not is_test and ($1::uuid is null or id = $1::uuid)
      order by code`,
    [branchScope],
  );
  const products = await q<any>(
    `select p.id, p.sku, p.name_ar, p.name_en, p.tax_rate::text, p.min_stock, p.active,
            (select json_object_agg(pp.branch_id, pp.price::text) from product_prices pp
              where pp.product_id = p.id and ($1::uuid is null or pp.branch_id = $1::uuid)) as prices,
            (select coalesce(sum(b.qty_on_hand),0)::int from batches b
              where b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)) as stock_total,
            (select json_object_agg(bs.branch_id, bs.qty) from (
               select branch_id, sum(qty_on_hand)::int as qty from batches
                where product_id = p.id group by branch_id
             ) bs where ($1::uuid is null or bs.branch_id = $1::uuid)) as branch_stock,
            (select round(coalesce(sum(b.qty_on_hand * coalesce(b.cost,0)) / nullif(sum(b.qty_on_hand),0), 0), 2)::text
               from batches b where b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)) as cost,
            p.category, p.favourite
       from products p where (p.active or $2::boolean) order by p.name_ar`,
    [branchScope, user.role === "owner"],
  );

  const active = products.filter((p) => p.active);
  const belowMin = active.filter((p) => Number(p.stock_total) <= Number(p.min_stock));
  const favourites = active.filter((p) => p.favourite);
  const categories = new Set(active.map((p) => p.category).filter(Boolean));

  const branchName = (b: { name_ar: string; name_en: string }) => (safe === "en" ? b.name_en : b.name_ar);
  const mineBranch: string | null = user.active_branch_id ?? user.branch_id ?? null;
  /** One figure where every branch agrees, a range where they do not. */
  const priceOf = (p: any) => {
    const mine = user.active_branch_id ?? user.branch_id;
    const all = branches.map((b) => Number(p.prices?.[b.id])).filter((n) => n > 0);
    if (mine && Number(p.prices?.[mine]) > 0) return egp(p.prices[mine], safe);
    if (!all.length) return "—";
    const low = Math.min(...all), high = Math.max(...all);
    return low === high ? egp(low, safe) : `${egp(low, safe)} – ${egp(high, safe)}`;
  };
  return (
    <>
      <PageHeader
        variant="plain"
        title={t(safe, "products_title")}
        subtitle={t(safe, "vat_notice")}
        actions={can(user.role, "products.write") ? <ProductForm locale={safe} branches={branches} /> : null}
      />
            <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <Stat label={t(safe, "products_title")} value={num(active.length, safe)} hint={t(safe, "active")} icon="stock" index={0} />
        <Stat label={t(safe, "low_stock_list")} value={num(belowMin.length, safe)} tone={belowMin.length ? "warn" : "ok"} icon="stock" index={1} />
        <Stat label={t(safe, "category")} value={num(categories.size, safe)} icon="products" index={2} />
        <Stat label={t(safe, "favourites")} value={num(favourites.length, safe)} icon="labels" index={3} />
      </div>
      {/* Cost is a fact about the whole catalogue, not about each card: while no item carries a
          cost it is said once here, and every card stays clean. */}
      {products.length && !products.some((p) => Number(p.cost) > 0) ? (
        <p className="mb-2 text-xs text-muted" data-testid="catalogue-cost-note">
          {t(safe, "cost")}: <span className="font-semibold">{t(safe, "stock_unpriced")}</span> — {t(safe, "stock_unpriced_hint")}
        </p>
      ) : null}
      <ListTools target="products" placeholder={t(safe, "search_placeholder")} locale={safe} />
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" data-list="products">
        {products.map((p) => (
          <CatalogueCard
            key={p.id}
            locale={safe}
            canWrite={can(user.role, "products.write")}
            priceText={priceOf(p)}
            branchId={user.active_branch_id ?? user.branch_id ?? null}
            branchStocks={branches.map((b) => ({
              id: b.id,
              name: branchName(b),
              qty: Number(p.branch_stock?.[b.id] ?? 0),
            }))}
            canActivate={branches.length > 0 && branches.every((b) => Number(p.prices?.[b.id]) > 0)}
            p={{
              id: p.id, sku: p.sku, name_ar: p.name_ar, name_en: p.name_en, category: p.category,
              price: mineBranch ? (p.prices?.[mineBranch] ?? null) : null,
              stock_total: Number(p.stock_total), min_stock: Number(p.min_stock), active: Boolean(p.active),
              cost: p.cost ?? null,
            }}
          />
        ))}
        {!products.length ? <div className="col-span-full"><Empty text={t(safe, "empty_checked")} /></div> : null}
      </div>

    </>
  );
}
