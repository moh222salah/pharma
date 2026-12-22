import { q } from "@/lib/db";
import { requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { isLocale, type Locale } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { CatalogBrowser } from "@/components/CatalogBrowser";

export const dynamic = "force-dynamic";

export default async function CatalogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await requirePage(safe, "products.read");
  const [categories, initialItems, count] = await Promise.all([
    q<{ source_category: string }>(
      "select source_category from egyptian_catalog group by source_category order by count(*) desc, source_category limit 500",
    ),
    q(
      `select c.source_id, c.name_ar, c.name_en, c.active_ingredients, c.manufacturer,
              c.barcode, c.barcode_valid, c.pack_units, c.source_category, c.regulatory_status,
              exists(select 1 from products p where p.source_catalog_id = c.source_id or p.sku = 'EGCAT-' || c.source_id::text or (c.barcode_valid and c.barcode is not null and p.barcode = c.barcode)) as already_added
         from egyptian_catalog c order by c.source_id limit 30`,
    ),
    q<{ total: string }>("select count(*)::text as total from egyptian_catalog"),
  ]);

  return (
    <>
      <PageHeader
        title={safe === "ar" ? "دليل أصناف السوق المصري" : "Egyptian Pharmacy Catalogue"}
        subtitle={safe === "ar"
          ? "بحث مرجعي ثنائي اللغة في الأدوية والمكملات والتجميل ومنتجات الرعاية. لا يُعد هذا الدليل اعتمادًا تنظيميًا أو قائمة أسعار."
          : "Bilingual reference search across medicines, supplements, cosmetics and care products. This is not regulatory approval or a live price list."}
      />
      <CatalogBrowser
        locale={safe}
        categories={categories.map((row) => row.source_category)}
        initialItems={initialItems}
        total={Number(count[0]?.total ?? 0)}
        canImport={can(user.role, "products.write")}
      />
    </>
  );
}
