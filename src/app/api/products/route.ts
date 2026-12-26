import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertCan, can } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";
import { scanCheck } from "@/lib/scan";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    const rows = await q(
      `select p.id, p.sku, p.barcode, p.name_ar, p.name_en, p.form, p.unit,
              p.tax_rate::text, p.min_stock, p.active, p.sort_order,
              (select json_object_agg(pp.branch_id, pp.price::text) from product_prices pp where pp.product_id = p.id) as prices,
              (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id and b.branch_id = $1::uuid) as stock_branch,
              (select coalesce(sum(b.qty_on_hand),0)::int from batches b where b.product_id = p.id) as stock_total
         from products p order by p.name_ar`,
      [branchId ?? null],
    );
    // The shelf's quantities are a stock figure, not part of reading a product: a role without
    // stock.view gets the catalogue and no numbers at all, rather than a zero that reads as empty.
    if (!can(user, "stock.view")) {
      for (const row of rows as any[]) {
        row.stock_branch = null;
        row.stock_total = null;
      }
    }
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
    // The same check digit the scanner runs, run again where the row is written: a code that cannot
    // be read cleanly is not a code, and a hand-typed one is kept but marked as unproven.
    const barcode = str(body.barcode, 60);
    const typedByHand = body.barcode_manual === true;
    if (barcode && scanCheck(barcode) === "suspect" && !typedByHand) return fail(400, "barcode_check_digit");
    const id = randomUUID();
    await tx(async (c) => {
      await c.query(
        `insert into products (id, sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock, category, barcode_verified)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [id, sku, barcode, nameAr, nameEn, str(body.form, 60), str(body.unit, 40),
         num(body.tax_rate), Math.round(num(body.min_stock)), str(body.category, 60),
         !(barcode && typedByHand)],
      );
      const prices = body.prices && typeof body.prices === "object" ? body.prices : {};
      for (const [branchId, price] of Object.entries(prices)) {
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
    assertCan(user, "pos.sell");
    const priceChanges = body.prices && typeof body.prices === "object" ? Object.entries(body.prices) : [];
    const currentProduct = await one<{ catalogue_status: string }>(`select catalogue_status from products where id = $1`, [id]);
    if (!currentProduct) return fail(404, "product_not_found");
    if (currentProduct.catalogue_status === "candidate" && body.active === true && body.catalogue_status !== "verified") {
      return fail(409, "candidate_requires_verification");
    }

    if (priceChanges.length) {
      assertCan(user, "prices.write");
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
    if (body.catalogue_status !== undefined) {
      assertCan(user, "products.write");
      const status = str(body.catalogue_status, 20);
      if (!["verified", "rejected"].includes(status ?? "")) return fail(400, "invalid_catalogue_status");
      values.push(status); fields.push(`catalogue_status = ${values.length}`);
      if (status === "rejected") {
        if (body.active === true) return fail(400, "rejected_product_cannot_be_activated");
        values.push(false); fields.push(`active = ${values.length}`);
      }
    }
    if (typeof body.active === "boolean" && body.catalogue_status !== "rejected") {
      assertCan(user, "products.write");
      values.push(body.active); fields.push(`active = ${values.length}`);
    }
    if (typeof body.favourite === "boolean") {
      // The cashier's star: whoever sells may keep the quick shelf.
      assertCan(user, "pos.sell");
      values.push(body.favourite); fields.push(`favourite = $${values.length}`);
    }
    if (body.category !== undefined) {
      assertCan(user, "products.write");
      values.push(str(body.category, 60)); fields.push(`category = $${values.length}`);
    }
    if (body.tax_rate !== undefined) {
      assertCan(user, "products.write");
      values.push(num(body.tax_rate)); fields.push(`tax_rate = $${values.length}`);
    }
    if (body.sort_order !== undefined) {
      // The owner's shelf order: a product with a number leads the till, lowest first.
      assertCan(user, "products.write");
      const n = body.sort_order === null || body.sort_order === "" ? null : Math.round(num(body.sort_order));
      values.push(n); fields.push(`sort_order = $${values.length}`);
    }
    if (body.barcode !== undefined) {
      assertCan(user, "products.write");
      const bc = str(body.barcode, 60);
      const typed = body.barcode_manual === true;
      if (bc && scanCheck(bc) === "suspect" && !typed) return fail(400, "barcode_check_digit");
      values.push(bc); fields.push(`barcode = $${values.length}`);
      values.push(!(bc && typed)); fields.push(`barcode_verified = $${values.length}`);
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
