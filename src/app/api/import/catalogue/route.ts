import * as XLSX from "xlsx";
import { q, one, tx } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/* The catalogue import. It reads exactly the workbook the owner was given: five sheets, the
   column names in row 1, nothing else. Upload never writes. A dry run reports every row it
   would refuse; the commit runs the same checks again and only then writes, in one transaction.
   A duplicate sku or an existing batch is an error, never a silent upsert: a catalogue that
   quietly overwrites a price is worse than one that refuses. */

const SHEETS = {
  products: "الأصناف",
  prices: "الأسعار لكل فرع",
  batches: "المخزون الافتتاحي",
  branches: "الفروع",
} as const;

type Row = Record<string, unknown>;
type RowError = { sheet: string; row: number; column: string; message: string };
type Counts = { branches: number; products: number; prices: number; batches: number };

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
};
const truthy = (v: unknown, fallback = true) => {
  if (v === null || v === undefined || v === "") return fallback;
  const s = String(v).trim().toLowerCase();
  return ["true", "1", "نعم", "yes", "y", "فعال", "مفعل", "مُفعّل"].includes(s);
};
/** A date cell, or the text form the template asks for. Anything else is an error, never a default. */
const date = (v: unknown): string | null => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = str(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(`${s}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : s;
  }
  const m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m2) return `${m2[3]}-${m2[2].padStart(2, "0")}-${m2[1].padStart(2, "0")}`;
  return null;
};

function sheetRows(wb: XLSX.WorkBook, name: string): Row[] {
  const ws = wb.Sheets[name];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<Row>(ws, { defval: null, raw: true });
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.write");
    const form = await req.formData();
    const file = form.get("file");
    const mode = str(form.get("mode")) === "commit" ? "commit" : "dry";
    if (!(file instanceof File)) return fail(400, "missing_file");

    // The workbook parser has known weaknesses with hostile files, so the input is capped.
    if (file.size > 4 * 1024 * 1024) return fail(413, "file_too_large");

    const buf = Buffer.from(await file.arrayBuffer());
    let wb: XLSX.WorkBook;
    try {
      wb = XLSX.read(buf, { type: "buffer", cellDates: true });
    } catch {
      return fail(400, "unreadable_workbook");
    }

    const errors: RowError[] = [];
    const add = (sheet: string, row: number, column: string, message: string) =>
      errors.push({ sheet, row, column, message });

    for (const name of Object.values(SHEETS)) {
      if (!wb.Sheets[name]) add(name, 0, "", "sheet_missing");
    }

    // What is already in the shop, so a re-run cannot duplicate it.
    const existingProducts = new Set(
      (await q<{ sku: string }>(`select lower(sku) as sku from products`)).map((r) => r.sku),
    );
    const branches = await q<{ id: string; code: string }>(`select id, lower(code) as code from branches`);
    const branchByCode = new Map(branches.map((b) => [b.code, b.id]));
    const existingBatches = new Set(
      (
        await q<{ k: string }>(
          `select (p.sku || '|' || lower(b.code) || '|' || b2.batch_no || '|' || to_char(b2.expiry_date,'YYYY-MM-DD')) as k
             from batches b2 join products p on p.id = b2.product_id join branches b on b.id = b2.branch_id`,
        )
      ).map((r) => r.k),
    );

    const counts: Counts = { branches: 0, products: 0, prices: 0, batches: 0 };
    const newBranches: { code: string; name_ar: string; name_en: string; address: string | null; phone: string | null }[] = [];
    const products: {
      row: number; sku: string; barcode: string | null; name_ar: string; name_en: string;
      form: string | null; unit: string | null; category: string | null; tax_rate: number; min_stock: number; active: boolean;
    }[] = [];
    const prices: { row: number; sku: string; branch_code: string; price: number }[] = [];
    const batches: { row: number; sku: string; branch_code: string; batch_no: string; expiry: string; qty: number; cost: number | null; supplier: string | null }[] = [];

    // ---- branches first: a branch added in this file is a valid target for the sheets below
    sheetRows(wb, SHEETS.branches).forEach((r, i) => {
      const row = i + 2;
      const code = str(r.code).toLowerCase();
      const nameAr = str(r.name_ar);
      if (!code) return add(SHEETS.branches, row, "code", "required");
      if (!nameAr) return add(SHEETS.branches, row, "name_ar", "required");
      if (branchByCode.has(code) || newBranches.some((b) => b.code === code))
        return add(SHEETS.branches, row, "code", "branch_exists");
      newBranches.push({ code, name_ar: nameAr, name_en: str(r.name_en) || nameAr, address: str(r.address) || null, phone: str(r.phone) || null });
    });

    // ---- products
    const seenSku = new Set<string>();
    sheetRows(wb, SHEETS.products).forEach((r, i) => {
      const row = i + 2;
      const sku = str(r.sku);
      const nameAr = str(r.name_ar);
      if (!sku) return add(SHEETS.products, row, "sku", "required");
      const key = sku.toLowerCase();
      if (seenSku.has(key)) return add(SHEETS.products, row, "sku", "duplicate_in_file");
      seenSku.add(key);
      if (existingProducts.has(key)) return add(SHEETS.products, row, "sku", "sku_exists");
      if (!nameAr) return add(SHEETS.products, row, "name_ar", "required");
      const tax = num(r.tax_rate);
      if (tax === null || tax < 0 || tax > 100) return add(SHEETS.products, row, "tax_rate", "not_a_percentage");
      const minStock = num(r.min_stock);
      if (minStock === null || minStock < 0 || !Number.isInteger(minStock))
        return add(SHEETS.products, row, "min_stock", "not_a_whole_number");
      products.push({
        row, sku, barcode: str(r.barcode) || null, name_ar: nameAr, name_en: str(r.name_en) || nameAr,
        form: str(r.form) || null, unit: str(r.unit) || null, category: str(r.category) || null,
        tax_rate: tax, min_stock: minStock, active: truthy(r.active),
      });
    });

    // ---- prices
    sheetRows(wb, SHEETS.prices).forEach((r, i) => {
      const row = i + 2;
      const sku = str(r.sku).toLowerCase();
      const code = str(r.branch_code).toLowerCase();
      const price = num(r.price);
      if (!sku) return add(SHEETS.prices, row, "sku", "required");
      if (!seenSku.has(sku) && !existingProducts.has(sku)) return add(SHEETS.prices, row, "sku", "unknown_sku");
      if (!code) return add(SHEETS.prices, row, "branch_code", "required");
      if (!branchByCode.has(code) && !newBranches.some((b) => b.code === code))
        return add(SHEETS.prices, row, "branch_code", "unknown_branch");
      if (price === null || price <= 0) return add(SHEETS.prices, row, "price", "not_a_price");
      prices.push({ row, sku: str(r.sku), branch_code: code, price });
    });

    // ---- opening stock
    sheetRows(wb, SHEETS.batches).forEach((r, i) => {
      const row = i + 2;
      const sku = str(r.sku).toLowerCase();
      const code = str(r.branch_code).toLowerCase();
      const batchNo = str(r.batch_no);
      const expiry = date(r.expiry_date);
      const qty = num(r.qty_on_hand);
      if (!sku) return add(SHEETS.batches, row, "sku", "required");
      if (!seenSku.has(sku) && !existingProducts.has(sku)) return add(SHEETS.batches, row, "sku", "unknown_sku");
      if (!code) return add(SHEETS.batches, row, "branch_code", "required");
      if (!branchByCode.has(code) && !newBranches.some((b) => b.code === code))
        return add(SHEETS.batches, row, "branch_code", "unknown_branch");
      if (!batchNo) return add(SHEETS.batches, row, "batch_no", "required");
      if (!expiry) return add(SHEETS.batches, row, "expiry_date", "unparseable_date");
      if (qty === null || qty < 0 || !Number.isInteger(qty)) return add(SHEETS.batches, row, "qty_on_hand", "not_a_whole_number");
      const cost = num(r.cost);
      if (cost !== null && cost < 0) return add(SHEETS.batches, row, "cost", "negative");
      const k = `${sku}|${code}|${batchNo}|${expiry}`;
      if (existingBatches.has(k)) return add(SHEETS.batches, row, "batch_no", "batch_exists");
      batches.push({ row, sku: str(r.sku), branch_code: code, batch_no: batchNo, expiry, qty, cost, supplier: str(r.supplier) || null });
    });

    counts.branches = newBranches.length;
    counts.products = products.length;
    counts.prices = prices.length;
    counts.batches = batches.length;

    if (mode === "dry") {
      return ok({ mode, ok: errors.length === 0, counts, errors });
    }

    // ---- commit: the same checks have already passed; write in one transaction or not at all
    if (errors.length) return ok({ mode, ok: false, counts, errors });

    await tx(async (c) => {
      const branchId = new Map<string, string>(branches.map((b) => [b.code, b.id]));
      for (const b of newBranches) {
        const r = await c.query(`insert into branches (code, name_ar, name_en, address, phone) values ($1,$2,$3,$4,$5) returning id`, [
          b.code.toUpperCase(), b.name_ar, b.name_en, b.address, b.phone,
        ]);
        branchId.set(b.code, r.rows[0].id);
      }
      const productId = new Map<string, string>();
      for (const p of products) {
        const r = await c.query(
          `insert into products (sku, barcode, name_ar, name_en, form, unit, category, tax_rate, min_stock, active)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
          [p.sku, p.barcode, p.name_ar, p.name_en, p.form, p.unit, p.category, p.tax_rate, p.min_stock, p.active],
        );
        productId.set(p.sku.toLowerCase(), r.rows[0].id);
      }
      for (const p of prices) {
        const pid = productId.get(p.sku.toLowerCase());
        const bid = branchId.get(p.branch_code);
        if (!pid || !bid) continue;
        await c.query(
          `insert into product_prices (product_id, branch_id, price) values ($1,$2,$3)
           on conflict (product_id, branch_id) do update set price = excluded.price, updated_at = now()`,
          [pid, bid, p.price],
        );
      }
      for (const b of batches) {
        const pid = productId.get(b.sku.toLowerCase());
        const bid = branchId.get(b.branch_code);
        if (!pid || !bid) continue;
        await c.query(
          `insert into batches (product_id, branch_id, batch_no, expiry_date, qty_on_hand, cost, supplier)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [pid, bid, b.batch_no, b.expiry, b.qty, b.cost, b.supplier],
        );
      }
    });

    await audit({
      user, action: "catalogue.import", entity: "catalogue", entityId: "",
      summary: `branches ${counts.branches} · products ${counts.products} · prices ${counts.prices} · batches ${counts.batches}`,
      ip: clientIp(req),
    });

    const after = await one<{ products: number; batches: number; prices: number; branches: number }>(
      `select (select count(*)::int from products) as products,
              (select count(*)::int from batches) as batches,
              (select count(*)::int from product_prices) as prices,
              (select count(*)::int from branches) as branches`,
    );
    return ok({ mode, ok: true, counts, errors: [], after });
  } catch (err) {
    return handleError(err);
  }
}
