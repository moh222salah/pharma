import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const url = new URL(req.url);
    const term = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const category = (url.searchParams.get("category") ?? "").trim().slice(0, 120);
    const page = Math.max(1, Math.min(5000, Number(url.searchParams.get("page")) || 1));
    const pageSize = 30;
    const filters: string[] = [];
    const params: unknown[] = [];

    if (term) {
      params.push(`%${term}%`);
      const p = params.length;
      params.push(term);
      filters.push(`(c.name_ar ilike $${p} or c.name_en ilike $${p}
        or c.active_ingredients ilike $${p} or c.manufacturer ilike $${p}
        or c.barcode = $${p + 1})`);
    }
    if (category) {
      params.push(category);
      filters.push(`c.source_category = $${params.length}`);
    }

    const where = filters.length ? `where ${filters.join(" and ")}` : "";
    const countRows = await q<{ total: string }>(
      `select count(*)::text as total from egyptian_catalog c ${where}`, params,
    );
    const dataParams = [...params, pageSize, (page - 1) * pageSize];
    const items = await q(
      `select c.source_id, c.name_ar, c.name_en, c.active_ingredients, c.manufacturer,
              c.barcode, c.barcode_valid, c.pack_units, c.source_category, c.regulatory_status,
              exists(select 1 from products p where p.source_catalog_id = c.source_id or p.sku = 'EGCAT-' || c.source_id::text or (c.barcode_valid and c.barcode is not null and p.barcode = c.barcode)) as already_added
         from egyptian_catalog c ${where}
        order by c.source_id
        limit $${dataParams.length - 1} offset $${dataParams.length}`,
      dataParams,
    );
    return ok({ items, total: Number(countRows[0]?.total ?? 0), page, page_size: pageSize, source: "egyptian_reference_catalogue" });
  } catch (error) {
    return handleError(error);
  }
}
