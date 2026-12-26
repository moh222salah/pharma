import { CatalogueCard } from "@/components/CatalogueCard";
import { q } from "@/lib/db";
import { ListTools } from "@/components/ListTools";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty, Stat } from "@/components/ui";
import { egp, num } from "@/lib/money";
import { ProductForm } from "@/components/ProductForm";
import { ScanToAdd } from "@/components/ScanToAdd";
import { PricingRulesPanel } from "@/components/PricingRulesPanel";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.write");
  const branches = await q<{ id: string; code: string; name_ar: string; name_en: string }>(
    `select id, code, name_ar, name_en from branches where active and not is_test order by code`,
  );
  const products = await q<any>(
    `select p.id, p.sku, p.barcode, p.name_ar, p.name_en, p.tax_rate::text, p.min_stock, p.active,
            (select json_object_agg(pp.branch_id, pp.price::text) from product_prices pp where pp.product_id = p.id) as prices,
            (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id) as stock_total,
            (select round(coalesce(sum(b.qty_on_hand * coalesce(b.cost,0)) / nullif(sum(b.qty_on_hand),0), 0), 2)::text from batches b where b.product_id = p.id) as cost,
            p.category, p.favourite, p.catalogue_status, p.market_price::text, p.market_price_seen_on,
            (select (min(b.expiry_date) - (now() at time zone 'Africa/Cairo')::date)::int from batches b
              where b.product_id = p.id and b.qty_on_hand > 0 and ($1::uuid is null or b.branch_id = $1::uuid)) as expiry_days
       from products p where p.active or p.catalogue_status = 'candidate' order by p.name_ar`,
    [user.active_branch_id ?? user.branch_id ?? null],
  );
  const [warn] = await q<{ value: string }>(`select value::text as value from settings where key = 'expiry_warn_days'`);
  const warnDays = Number(String(warn?.value ?? "").replace(/"/g, "")) || 90;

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
        actions={
          can(user, "products.write") ? (
            <div className="flex flex-wrap items-center gap-2">
              <ScanToAdd locale={safe} codes={active.map((p) => ({
                code: p.barcode ?? "", sku: p.sku,
                name: safe === "en" ? (p.name_en || p.name_ar) : p.name_ar,
                latin: safe === "en" ? p.name_ar : (p.name_en || undefined),
                priceText: priceOf(p), stock: p.stock_total, category: p.category ?? null,
              }))} />
              <ProductForm locale={safe} branches={branches} />
            </div>
          ) : null
        }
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
      {can(user, "prices.write") && mineBranch ? <PricingRulesPanel locale={safe} branchId={mineBranch} /> : null}
      <ListTools target="products" placeholder={t(safe, "search_placeholder")} locale={safe} />
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" data-list="products">
        {products.map((p) => (
          <CatalogueCard
            key={p.id}
            locale={safe}
            canWrite={can(user, "products.write")}
            priceText={priceOf(p)}
            branchId={user.active_branch_id ?? user.branch_id ?? null}
            p={{
              id: p.id, sku: p.sku, name_ar: p.name_ar, name_en: p.name_en, category: p.category,
              price: mineBranch ? (p.prices?.[mineBranch] ?? null) : null,
              stock_total: Number(p.stock_total), min_stock: Number(p.min_stock), active: Boolean(p.active),
              cost: p.cost ?? null, catalogue_status: p.catalogue_status ?? "manual", market_price: p.market_price ?? null, market_price_seen_on: p.market_price_seen_on ?? null,
              expiry_days: p.expiry_days != null && Number(p.expiry_days) <= warnDays ? Number(p.expiry_days) : null,
            }}
          />
        ))}
        {!products.length ? <div className="col-span-full"><Empty text={t(safe, "empty_checked")} /></div> : null}
      </div>

    </>
  );
}
