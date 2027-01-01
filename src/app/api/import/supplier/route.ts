import { readSheets, toRows, type Row, type Sheets } from "@/lib/spreadsheet";
import { q, tx } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, ok, requireEditor, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/* The distributor's own file, as it arrives: one sheet, headers in row 1, xlsx or csv, Arabic or
   English headers, columns in any order. Nothing is read by position and nothing is invented: a
   blank cell stays blank, a row without a barcode is reported and skipped, and a code that already
   exists in the shop is not written over. A dry run counts what would happen; the commit does the
   same checks again and writes in one transaction or not at all. */

type RowError = { row: number; column: string; message: string };
type Counts = { rows: number; bind: number; existing: number; missingBarcode: number; missingName: number; duplicates: number; prices: number };

const norm = (s: string) =>
  s.trim().toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[إأآا]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[_\-.()\/\\]/g, " ")
    .replace(/\s+/g, " ");

const ALIASES: Record<string, string[]> = {
  barcode: ["barcode", "bar code", "ean", "gtin", "upc", "الباركود", "باركود", "الكود الدولي", "كود المنتج", "كود الصنف"],
  name_ar: ["name ar", "arabic name", "name arabic", "الاسم بالعربية", "الاسم العربي", "اسم الصنف", "الصنف", "اسم المنتج", "الاسم"],
  name_en: ["name en", "english name", "name english", "الاسم بالانجليزية", "الاسم بالانجليزيه", "الاسم الانجليزي"],
  form: ["form", "dosage form", "shape", "الشكل", "شكل الدواء"],
  strength: ["strength", "concentration", "dose", "التركيز", "الجرعة"],
  pack: ["pack", "pack size", "size", "package", "الحجم", "العبوة", "حجم العبوة"],
  price: ["price", "retail price", "selling price", "السعر", "سعر البيع", "سعر الجمهور", "سعر التجزئة"],
  category: ["category", "group", "class", "التصنيف", "المجموعة", "الفئة"],
  sku: ["sku", "item code", "الكود", "كود الصنف الداخلي"],
};

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const digits = (v: unknown) => str(v).replace(/[^\d]/g, "");
const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "products.write");
    const form = await req.formData();
    const file = form.get("file");
    const mode = str(form.get("mode")) === "commit" ? "commit" : "dry";
    if (!(file instanceof File)) return fail(400, "missing_file");
    if (file.size > 4 * 1024 * 1024) return fail(413, "file_too_large");

    const buf = Buffer.from(await file.arrayBuffer());
    let wb: Sheets;
    try {
      wb = await readSheets(buf);
    } catch {
      return fail(400, "unreadable_workbook");
    }
    const sheet = wb.values().next().value;
    if (!sheet) return fail(400, "unreadable_workbook");
    const rows = toRows(sheet, "");
    const empty = { rows: 0, bind: 0, existing: 0, missingBarcode: 0, missingName: 0, duplicates: 0, prices: 0 };
    if (!rows.length) return ok({ mode, ok: false, counts: empty, errors: [{ row: 1, column: "", message: "empty_sheet" }], headers: [] });

    const rawHeaders = Object.keys(rows[0]);
    const map = new Map<string, string>();
    for (const h of rawHeaders) {
      const n = norm(h);
      for (const [field, names] of Object.entries(ALIASES)) {
        if (map.has(field)) continue;
        if (names.some((a) => n === norm(a) || n.includes(norm(a)))) { map.set(field, h); break; }
      }
    }
    if (!map.has("barcode")) {
      return ok({ mode, ok: false, headers: rawHeaders, mapped: Object.fromEntries(map), counts: { ...empty, rows: rows.length }, errors: [{ row: 1, column: "", message: "no_barcode_column" }] });
    }

    const existing = new Set<string>();
    for (const r of await q<{ barcode: string }>(`select barcode from products where barcode is not null and barcode <> ''`)) existing.add(r.barcode);
    const branches = await q<{ id: string }>(`select id from branches where active and not is_test`);

    const errors: RowError[] = [];
    const counts: Counts = { rows: rows.length, bind: 0, existing: 0, missingBarcode: 0, missingName: 0, duplicates: 0, prices: 0 };
    const seen = new Set<string>();
    const fresh: { barcode: string; sku: string; name_ar: string; name_en: string | null; form: string | null; unit: string | null; category: string | null; price: number | null }[] = [];
    const priced: { barcode: string; price: number }[] = [];

    rows.forEach((r, i) => {
      const row = i + 2;
      const barcode = digits(r[map.get("barcode")!]);
      const nameAr = str(map.has("name_ar") ? r[map.get("name_ar")!] : "");
      const nameEn = str(map.has("name_en") ? r[map.get("name_en")!] : "");
      const price = map.has("price") ? num(r[map.get("price")!]) : null;
      const formCell = str(map.has("form") ? r[map.get("form")!] : "") || null;
      const pack = str(map.has("pack") ? r[map.get("pack")!] : "") || null;
      const strength = str(map.has("strength") ? r[map.get("strength")!] : "") || null;
      const category = str(map.has("category") ? r[map.get("category")!] : "") || null;
      const skuCell = str(map.has("sku") ? r[map.get("sku")!] : "");

      if (!barcode) { counts.missingBarcode++; errors.push({ row, column: "barcode", message: "missing_barcode" }); return; }
      if (seen.has(barcode)) { counts.duplicates++; errors.push({ row, column: "barcode", message: "duplicate_in_file" }); return; }
      seen.add(barcode);
      if (existing.has(barcode)) { counts.existing++; return; }
      const name = nameAr || nameEn;
      if (!name) { counts.missingName++; errors.push({ row, column: "name", message: "missing_name" }); return; }
      const unit = [strength, pack].filter(Boolean).join(" ") || null;
      // name_en is not nullable in the catalogue, and a name copied from the file is not an invention:
      // when the file carries only one language, that name stands in both columns.
      fresh.push({ barcode, sku: skuCell || barcode, name_ar: name, name_en: nameEn || name, form: formCell, unit, category, price });
      counts.bind++;
      if (price !== null) { counts.prices++; priced.push({ barcode, price }); }
    });

    const report = { mode, ok: errors.length === 0, headers: rawHeaders, mapped: Object.fromEntries(map), counts, errors: errors.slice(0, 40) };
    if (mode === "dry") return ok(report);
    if (!fresh.length) return ok({ ...report, ok: false });

    // One statement for the products and one for their prices: a row at a time was a round trip each,
    // and a thousand-row file ran past the function's time limit.
    await tx(async (c) => {
      const { rows: made } = await c.query(
        `insert into products (sku, barcode, name_ar, name_en, form, unit, category, tax_rate, min_stock, active)
         select r.sku, r.barcode, r.name_ar, r.name_en, r.form, r.unit, r.category, 0, 0, true
           from jsonb_to_recordset($1::jsonb) as r(sku text, barcode text, name_ar text, name_en text, form text, unit text, category text)
         returning id, barcode`,
        [JSON.stringify(fresh)],
      );
      const ids = new Map<string, string>(made.map((m: any) => [m.barcode, m.id]));
      await c.query(
        `insert into product_prices (product_id, branch_id, price)
         select r.id, b.id, r.price
           from jsonb_to_recordset($1::jsonb) as r(id uuid, price numeric)
           cross join unnest($2::uuid[]) as b(id)
         on conflict (product_id, branch_id) do update set price = excluded.price, updated_at = now()`,
        [JSON.stringify(priced.map((p) => ({ id: ids.get(p.barcode), price: p.price }))), branches.map((b) => b.id)],
      );
    });

    await audit({ user, action: "import.supplier", entity: "products", summary: `${counts.bind} bound, ${counts.prices} priced, ${counts.rows} rows`, ip: clientIp(req) });
    return ok({ ...report, ok: true });
  } catch (e) {
    return handleError(e);
  }
}
