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

  return (
    <>
      <PageHeader
        title={t(safe, "products_title")}
        subtitle={t(safe, "vat_notice")}
        actions={can(user.role, "products.write") ? <ProductForm locale={safe} branches={branches} /> : null}
      />
            <div className="mb-3 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <Stat label={t(safe, "products_title")} value={num(active.length, safe)} hint={t(safe, "active")} icon="stock" index={0} />
        <Stat label={t(safe, "low_stock_list")} value={num(belowMin.length, safe)} tone={belowMin.length ? "warn" : "ok"} icon="stock" index={1} />
        <Stat label={t(safe, "category")} value={num(categories.size, safe)} icon="products" index={2} />
        <Stat label={t(safe, "favourites")} value={num(favourites.length, safe)} icon="labels" index={3} />
      </div>
      <ListTools target="products" placeholder={t(safe, "search_placeholder")} locale={safe} />
<div className="card hidden overflow-x-auto md:block">
        {products.length ? (
          <table data-table="products" className="table min-w-[720px]">
            <thead>
              <tr>
                <th>{t(safe, "name_ar")}</th>
                <th>{t(safe, "sku")}</th>
                <th>{t(safe, "category")}</th>
                <th>{t(safe, "tax_rate")}</th>
                {branches.map((b) => <th key={b.id} className="text-end">{safe === "en" ? b.name_en : b.name_ar}</th>)}
                <th className="text-end">{t(safe, "stock_left")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} data-row>
                  <td>
                    <div className="flex items-center gap-3">
                      <FormArt names={[p.name_en, p.name_ar]} />
                      <div className="min-w-0">
                        <div className="font-medium">{safe === "en" ? p.name_en : p.name_ar}</div>
                        <div className="text-xs text-muted">{safe === "en" ? p.name_ar : p.name_en}</div>
                      </div>
                    </div>
                  </td>
                  <td className="font-mono text-xs">{p.sku}</td>
                  <td className="text-xs">{p.category ? <span className="badge-muted">{p.category}</span> : <span className="text-ink/25">—</span>}</td>
                  <td className="tabular-nums">{Number(p.tax_rate)}%</td>
                  {branches.map((b) => (
                    <td key={b.id} className="text-end tabular-nums">
                      {p.prices?.[b.id] ? egp(p.prices[b.id], safe) : <span className="text-ink/25">—</span>}
                    </td>
                  ))}
                  <td className="text-end tabular-nums">{p.stock_total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-6"><Empty text={t(safe, "empty_checked")} /></div>}
      </div>

      <div className="space-y-2 md:hidden" data-list="products">
        {products.map((p) => (
          <div key={p.id} className="card press-soft p-3" data-row>
            <div className="flex items-start gap-3">
              <FormArt names={[p.name_en, p.name_ar]} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium leading-snug">{safe === "en" ? p.name_en : p.name_ar}</div>
                <div className="mt-0.5 text-[11px] text-muted">{p.category ?? "—"} · {p.sku}</div>
              </div>
              <div className="shrink-0 text-end">
                <div className="text-sm font-semibold tabular-nums">{p.stock_total}</div>
                <div className="text-[11px] text-muted">{t(safe, "stock_left")}</div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
              {branches.map((b) => (
                <span key={b.id} className="tabular-nums">
                  {safe === "en" ? b.name_en : b.name_ar}: {p.prices?.[b.id] ? egp(p.prices[b.id], safe) : "—"}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
