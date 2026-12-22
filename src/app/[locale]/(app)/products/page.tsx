import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { PageHeader, Empty } from "@/components/ui";
import { egp } from "@/lib/money";
import { ProductForm } from "@/components/ProductForm";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");
  const branchId = user.role === "owner" ? null : user.branch_id;
  const branches = await q<{ id: string; code: string; name_ar: string; name_en: string }>(
    `select id, code, name_ar, name_en from branches where active and ($1::uuid is null or id = $1::uuid) order by code`,
    [branchId],
  );
  const products = await q<any>(
    `select p.id, p.sku, p.name_ar, p.name_en, p.generic_name, p.manufacturer, p.category,
            p.product_type, p.registration_no, p.regulatory_status, p.prescription_class,
            p.tax_rate::text, p.min_stock, p.active,
            (select json_object_agg(pp.branch_id, pp.price::text) from product_prices pp where pp.product_id = p.id) as prices,
            (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id and ($1::uuid is null or b.branch_id = $1::uuid)) as stock_total
       from products p order by p.name_ar`,
    [branchId],
  );

  return (
    <>
      <PageHeader
        title={t(safe, "products_title")}
        subtitle={t(safe, "vat_notice")}
        actions={can(user.role, "products.write") ? <ProductForm locale={safe} branches={branches} /> : null}
      />
      <section className="card card-pad">
        <div className="mb-3 flex items-center justify-between gap-2"><div><h2 className="h2">{t(safe, "products_title")}</h2><p className="form-hint">{t(safe, "stock_left")} · {t(safe, "tax_rate")}</p></div><span className="badge-muted">{products.length}</span></div>
        <div className="table-wrap">
        {products.length ? (
          <table className="table min-w-[920px]">
            <thead>
              <tr>
                <th>{safe === "ar" ? "اسم الصنف" : "Product"}</th>
                <th>{t(safe, "sku")}</th>
                <th>{safe === "ar" ? "المادة الفعالة / التصنيف" : "Ingredient / category"}</th>
                <th>{safe === "ar" ? "حالة الاعتماد" : "Regulatory status"}</th>
                <th>{t(safe, "tax_rate")}</th>
                {branches.map((b) => <th key={b.id} className="text-end">{safe === "ar" ? b.name_ar : b.name_en}</th>)}
                <th className="text-end">{t(safe, "stock_left")}</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="font-medium">{safe === "ar" ? p.name_ar : p.name_en}</div>
                    <div className="text-xs text-ink/45">{safe === "ar" ? p.name_en : p.name_ar}</div>
                  </td>
                  <td className="font-mono text-xs">{p.sku}</td>
                  <td><div className="text-xs">{p.generic_name || "—"}</div><div className="text-[10px] text-ink/45">{p.category || p.product_type}</div><div className="text-[10px] text-ink/40">{p.registration_no || ""}</div></td>
                  <td><span className="badge-muted">{p.regulatory_status === "verified" ? (safe === "ar" ? "متحقق" : "Verified") : t(safe, "regulatory_unverified")}</span><div className="mt-1 text-[10px]">{p.active ? (safe === "ar" ? "نشط" : "Active") : (safe === "ar" ? "موقوف" : "Disabled")}</div></td>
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
        ) : <div className="p-6"><Empty text={t(safe, "no_data")} /></div>}
        </div>
      </section>
    </>
  );
}
