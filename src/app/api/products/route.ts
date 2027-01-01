import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertCan, can } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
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
    const user = await requireEditor();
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
    // A code that fails its check digit is recorded, never refused: a correctly printed pack whose
    // printed code does not add up is still that pack, and turning the shop away from its own stock
    // was the bug. The row carries the doubt instead, visibly, as an unverified code.
    // One code, one item. A second row bound to a code the shop already carries would split its
    // stock across two products and make every scan a coin toss, so the write is refused here.
    if (barcode) {
      const clash = await one<{ name_ar: string }>(
        `select name_ar from products where barcode = $1 limit 1`, [barcode]);
      if (clash) return fail(409, "barcode_duplicate");
    }
    const id = randomUUID();
    await tx(async (c) => {
      await c.query(
        `insert into products (id, sku, barcode, name_ar, name_en, form, unit, tax_rate, min_stock, category, barcode_verified)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [id, sku, barcode, nameAr, nameEn, str(body.form, 60), str(body.unit, 40),
         num(body.tax_rate), Math.round(num(body.min_stock)), str(body.category, 60),
         Boolean(barcode) && !typedByHand && scanCheck(barcode ?? "") === "ok"],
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
    const user = await requireEditor();
    const body = await readJson(req);
    const id = str(body.id, 64);
    if (!id) return fail(400, "missing_id");
    assertCan(user, "pos.sell");
    // The product has to be one this organization owns. A record from another organization is not
    // found here, and the answer says so rather than reporting a change that never happened.
    if (!(await one(`select 1 from products where id = $1`, [id]))) return fail(404, "not_found");
    const priceChanges = body.prices && typeof body.prices === "object" ? Object.entries(body.prices) : [];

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
    if (typeof body.active === "boolean") {
      assertCan(user, "products.write");
      values.push(body.active); fields.push(`active = $${values.length}`);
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
      if (bc) {
        const clash = await one<{ name_ar: string }>(
          `select name_ar from products where barcode = $1 and id <> $2::uuid limit 1`, [bc, id]);
        if (clash) return fail(409, "barcode_duplicate");
      }
      values.push(bc); fields.push(`barcode = $${values.length}`);
      values.push(Boolean(bc) && !typed && scanCheck(bc ?? "") === "ok"); fields.push(`barcode_verified = $${values.length}`);
    }
    if (body.min_stock !== undefined) {
      assertCan(user, "products.write");
      values.push(Math.round(num(body.min_stock))); fields.push(`min_stock = $${values.length}`);
    }
    if (fields.length) {
      values.push(id);
      const changed = await q(`update products set ${fields.join(", ")} where id = $${values.length} returning id`, values);
      if (!changed.length) return fail(404, "not_found");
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
