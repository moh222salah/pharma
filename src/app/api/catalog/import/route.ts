import { randomUUID } from "node:crypto";
import { one, tx } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, readJson, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

function classify(category: string) {
  const value = category.toLowerCase();
  if (/veterinary|vet medicine/.test(value)) return "veterinary";
  if (/vaccine|immunoglobulin|biological/.test(value)) return "biological";
  if (/herbal|herb medicine|phytotherapy/.test(value)) return "herbal";
  if (/biocide|disinfectant|insecticide/.test(value)) return "biocide";
  if (/skin care|hair care|sun block|sunblock|whitening|soap|oral care|shampoo|conditioner|facial|makeup|perfume|moistur|cosmetic|lotion|serum|cleanser/.test(value)) return "cosmetic";
  if (/vitamin|supplement|omega|iron supplement|calcium supplement|zinc supplement|probiotic|lactoferrin|amino acid|collagen|food supplement|multivitamin/.test(value)) return "dietary_supplement";
  if (/complementary|homeopathic/.test(value)) return "complementary";
  if (/baby care|milk products|infant|formula/.test(value)) return "other";
  return "human_pharmaceutical";
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.write");
    const body = await readJson<{ source_id?: number | string }>(req);
    const sourceId = Number(body.source_id);
    if (!Number.isSafeInteger(sourceId) || sourceId <= 0) return fail(400, "invalid_source_id");

    const item = await one<{
      source_id: number; name_ar: string; name_en: string; active_ingredients: string | null;
      manufacturer: string | null; barcode: string | null; barcode_valid: boolean; source_category: string;
    }>(
      `select source_id, name_ar, name_en, active_ingredients, manufacturer, barcode, barcode_valid, source_category
         from egyptian_catalog where source_id = $1`,
      [sourceId],
    );
    if (!item) return fail(404, "catalog_item_not_found");

    const existing = await one<{ id: string }>(
      `select id from products
        where source_catalog_id = $1 or sku = $2
           or ($3::text is not null and barcode = $3)
        limit 1`,
      [sourceId, `EGCAT-${sourceId}`, item.barcode_valid ? item.barcode : null],
    );
    if (existing) return ok({ ok: true, id: existing.id, already_exists: true });

    const id = randomUUID();
    await tx(async (client) => {
      await client.query(
        `insert into products
          (id, sku, barcode, name_ar, name_en, generic_name, manufacturer, category,
           product_type, regulatory_status, prescription_class, source_catalog_id,
           tax_rate, min_stock, active)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'unverified','unknown',$10,0,0,false)`,
        [
          id, `EGCAT-${sourceId}`, item.barcode_valid ? item.barcode : null,
          item.name_ar || item.name_en, item.name_en || item.name_ar, item.active_ingredients,
          item.manufacturer, item.source_category, classify(item.source_category), sourceId,
        ],
      );
    });

    await audit({
      user, action: "product.catalog_import", entity: "product", entityId: id,
      summary: `Imported reference item ${sourceId}; disabled pending pharmacist and EDA review`,
      ip: clientIp(req),
    });
    return ok({ ok: true, id, already_exists: false, active: false, regulatory_status: "unverified" });
  } catch (error) {
    return handleError(error);
  }
}
