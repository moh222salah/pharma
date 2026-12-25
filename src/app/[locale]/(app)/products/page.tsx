import { FormArt } from "@/components/FormArt";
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
  const branches = await q<{ id: string; code: string; name_ar: string; name_en: string }>(
    `select id, code, name_ar, name_en from branches where active and not is_test order by code`,
  );
  const products = await q<any>(
    `select p.id, p.sku, p.name_ar, p.name_en, p.tax_rate::text, p.min_stock, p.active,
            (select json_object_agg(pp.branch_id, pp.price::text) from product_prices pp where pp.product_id = p.id) as prices,
            (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id) as stock_total,
            p.category, p.favourite
       from products p where p.active order by p.name_ar`,
  );

  const active = products.filter((p) => p.active);
  const belowMin = active.filter((p) => Number(p.stock_total) <= Number(p.min_stock));
  const favourites = active.filter((p) => p.favourite);
  const categories = new Set(active.map((p) => p.category).filter(Boolean));

  const branchName = (b: { name_ar: string; name_en: string }) => (safe === "en" ? b.name_en : b.name_ar);
  /** One figure where every branch agrees, a range where they do not. */
  const priceOf = (p: any) => {
    const mine = user.active_branch_id ?? user.branch_id;
    const all = branches.map((b) => Number(p.prices?.[b.id])).filter((n) => n > 0);
    if (mine && Number(p.prices?.[mine]) > 0) return egp(p.prices[mine], safe);
    if (!all.length) return "—";
    const low = Math.min(...all), high = Math.max(...all);
    return low === high ? egp(low, safe) : `${egp(low, safe)} – ${egp(high, safe)}`;
  };
  const branchPrices = (p: any) => (
    <details className="text-[11px] text-muted">
      <summary className="flex min-h-[32px] cursor-pointer items-center">{t(safe, "branch_prices")}</summary>
      <ul className="mt-1 space-y-0.5">
        {branches.map((b) => (
          <li key={b.id} className="flex justify-between gap-3"><span>{branchName(b)}</span><span className="tabular-nums">{p.prices?.[b.id] ? egp(p.prices[b.id], safe) : "—"}</span></li>
        ))}
      </ul>
    </details>
  );

  return (
    <>
      <PageHeader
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
      <ListTools target="products" placeholder={t(safe, "search_placeholder")} locale={safe} />
      <div className="card mt-3 hidden overflow-x-auto md:block">
        {products.length ? (
          <table data-table="products" className="table w-full">
            <thead>
              <tr>
                <th>{t(safe, "name_ar")}</th>
                <th>{t(safe, "category")}</th>
                <th className="text-end">{t(safe, "price")}</th>
                <th className="text-end">{t(safe, "stock_left")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} data-row>
                  <td>
                    <div className="flex items-center gap-3">
                      <FormArt names={[p.name_ar, p.name_en, p.category]} />
                      <div className="min-w-0">
                        <div className="font-medium leading-snug">{p.favourite ? <span className="me-1 text-warn" aria-hidden>★</span> : null}{safe === "en" ? p.name_en : p.name_ar}</div>
                        <div className="text-xs text-muted">{safe === "en" ? p.name_ar : p.name_en}</div>
                        <div className="font-mono text-[11px] text-muted">{p.sku}</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-xs">{p.category ? <span className="badge-muted">{p.category}</span> : <span className="text-ink/25">—</span>}</td>
                  <td className="text-end">
                    <div className="font-semibold tabular-nums">{priceOf(p)}</div>
                    {branchPrices(p)}
                  </td>
                  <td className="text-end"><span className={`tabular-nums ${Number(p.stock_total) <= 0 ? "badge-bad" : Number(p.stock_total) <= Number(p.min_stock) ? "badge-warn" : "badge-muted"}`}>{p.stock_total}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>

      <div className="mt-3 space-y-2 md:hidden" data-list="products">
        {products.map((p) => (
          <div key={p.id} className="card p-3" data-row>
            <div className="flex items-start gap-3">
              <FormArt names={[p.name_ar, p.name_en, p.category]} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium leading-snug">{safe === "en" ? p.name_en : p.name_ar}</div>
                <div className="mt-0.5 text-[11px] text-muted">{p.category ?? "—"} · {p.sku}</div>
              </div>
              <span className={`shrink-0 tabular-nums ${Number(p.stock_total) <= 0 ? "badge-bad" : "badge-muted"}`}>{p.stock_total}</span>
            </div>
            <div className="mt-2 flex items-start justify-between gap-3">
              <span className="text-sm font-semibold tabular-nums text-accent">{priceOf(p)}</span>
              {branchPrices(p)}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
