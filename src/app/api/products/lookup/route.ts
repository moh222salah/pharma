import { one } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { fail, handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

function normalizeBarcode(value: string) {
  return value.replace(/[\s-]/g, "").replace(/\u001d/g, "").slice(0, 80);
}

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const barcode = normalizeBarcode(new URL(req.url).searchParams.get("barcode") ?? "");
    if (!barcode || !/^[0-9A-Za-z]+$/.test(barcode)) return fail(400, "invalid_barcode");

    const existing = await one<any>(
      `select p.id, p.sku, p.barcode, p.name_ar, p.name_en, p.form, p.unit,
              p.generic_name, p.manufacturer, p.category, p.product_type,
              p.registration_no, p.prescription_class, p.tax_rate::text, p.min_stock,
              p.regulatory_status, p.active,
              'products' as match_source
         from products p where p.barcode = $1 limit 1`,
      [barcode],
    );
    if (existing) return ok({ found: true, product: existing, source: "existing_inventory" });

    const reference = await one<any>(
      `select source_id, barcode, name_ar, name_en, active_ingredients as generic_name,
              manufacturer, source_category as category, pack_units as unit,
              regulatory_status, barcode_valid
         from egyptian_catalog
        where barcode = $1
        order by barcode_valid desc, source_id
        limit 1`,
      [barcode],
    );
    if (!reference) return ok({ found: false, barcode, source: "not_found" });

    return ok({
      found: true,
      verified: false,
      source: "egyptian_reference_catalogue",
      product: {
        barcode: reference.barcode,
        name_ar: reference.name_ar,
        name_en: reference.name_en,
        generic_name: reference.generic_name,
        manufacturer: reference.manufacturer,
        category: reference.category,
        unit: reference.unit,
        product_type: "human_pharmaceutical",
        prescription_class: "unknown",
        regulatory_status: "unverified",
        active: false,
      },
      notice: "reference_data_requires_pharmacist_and_regulatory_verification",
    });
  } catch (error) {
    return handleError(error);
  }
}
