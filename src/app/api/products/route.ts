import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    if (user.role !== "owner" && !branchId) return fail(403, "branch_forbidden");
    if (branchId) assertBranch(user, branchId);
    const rows = await q(
      `select p.id, p.sku, p.barcode, p.name_ar, p.name_en, p.form, p.unit,
              p.tax_rate::text, p.min_stock, p.active,
              (select json_object_agg(pp.branch_id, pp.price::text) from product_prices pp where pp.product_id = p.id and ($2::boolean or pp.branch_id = $1::uuid)) as prices,
              (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id and b.branch_id = $1::uuid) as stock_branch,
              (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id and ($2::boolean or b.branch_id = $1::uuid)) as stock_total
         from products p order by p.name_ar`,
      [branchId ?? null, user.role === "owner"],
    );
    return ok({ products: rows });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.write");
    const body = await readJson(req);
    const nameAr = str(body.name_ar, 200);
    const nameEn = str(body.name_en, 200) ?? nameAr;
    if (!nameAr) return fail(400, "missing_name");
    const sku = str(body.sku, 60) ?? `SKU-${Date.now()}`;
    const taxRate = Number(body.tax_rate ?? 0);
    const minStock = Number(body.min_stock ?? 0);
    const prices = body.prices && typeof body.prices === "object" ? Object.entries(body.prices) : [];
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100 || !Number.isInteger(minStock) || minStock < 0) return fail(400, "invalid_product_values");
    if (prices.some(([, price]) => !Number.isFinite(Number(price)) || Number(price) < 0)) return fail(400, "invalid_product_price");
    const id = randomUUID();
    await tx(async (c) => {
      await c.query(
        `insert into products (id, sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [id, sku, str(body.barcode, 60), nameAr, nameEn, str(body.form, 60), str(body.unit, 40),
         taxRate, minStock],
      );
      for (const [branchId, price] of prices) {
        await c.query(
          `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
           on conflict (product_id, branch_id) do update set price = excluded.price, updated_at = now()`,
          [id, branchId, num(price)],
        );
      }
    });
    await audit({ user, action: "product.create", entity: "product", entityId: id, summary: nameAr, ip: clientIp(req) });
    return ok({ ok: true, id });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const id = str(body.id, 64);
    if (!id) return fail(400, "missing_id");
    const priceChanges = body.prices && typeof body.prices === "object" ? Object.entries(body.prices) : [];

    if (priceChanges.length) {
      assertCan(user, "prices.write");
      if (priceChanges.some(([, price]) => !Number.isFinite(Number(price)) || Number(price) < 0)) return fail(400, "invalid_product_price");
      for (const [branchId, price] of priceChanges) {
        await q(
          `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
           on conflict (product_id, branch_id) do update set price = excluded.price, updated_at = now()`,
          [id, branchId, num(price)],
        );
      }
    }
    const fields: string[] = [];
    const values: unknown[] = [];
    if (typeof body.active === "boolean") {
      assertCan(user, "products.write");
      values.push(body.active); fields.push(`active = $${values.length}`);
    }
    if (body.tax_rate !== undefined) {
      assertCan(user, "products.write");
      values.push(num(body.tax_rate)); fields.push(`tax_rate = $${values.length}`);
    }
    if (body.min_stock !== undefined) {
      assertCan(user, "products.write");
      values.push(Math.round(num(body.min_stock))); fields.push(`min_stock = $${values.length}`);
    }
    if (fields.length) {
      values.push(id);
      await q(`update products set ${fields.join(", ")} where id = $${values.length}`, values);
    }
    await audit({
      user, action: "product.update", entity: "product", entityId: id,
      summary: [priceChanges.length ? `${priceChanges.length} price(s)` : null, ...fields].filter(Boolean).join(", "),
      ip: clientIp(req),
    });
    return ok();
  } catch (err) {
    return handleError(err);
  }
}
