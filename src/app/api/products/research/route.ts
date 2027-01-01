import { requireUser, ok, fail, handleError } from "@/lib/api";
import { one } from "@/lib/db";

export const dynamic = "force-dynamic";

/** A field that came from a source says so, and says it still needs a human's eye: a shop that
 *  saves a researched name without looking is a shop that prints the wrong thing on a receipt. */
type Sourced = { value: string; source: string; url: string };
type Fields = {
  name_ar?: Sourced; name_en?: Sourced; brand?: Sourced; category?: Sourced;
  pack_size?: Sourced; form?: Sourced; image?: Sourced;
};

const OPEN = [
  { key: "openfoodfacts", label: "Open Food Facts", url: (c: string) => `https://world.openfoodfacts.org/api/v2/product/${c}.json` },
  { key: "openbeautyfacts", label: "Open Beauty Facts", url: (c: string) => `https://world.openbeautyfacts.org/api/v2/product/${c}.json` },
  { key: "openproductsfacts", label: "Open Products Facts", url: (c: string) => `https://world.openproductsfacts.org/api/v2/product/${c}.json` },
];

const arabic = /[\u0600-\u06FF]/;
const latin = /[A-Za-z]/;

async function getJson(url: string, ms = 3500) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "user-agent": "PharmaPOS/1.0 (shop catalogue lookup)", accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** The shop's own catalogue first: a code already known is never researched over the network. */
export async function GET(req: Request) {
  try {
    await requireUser();
    const code = (new URL(req.url).searchParams.get("barcode") ?? "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 20);
    if (code.length < 6) return fail(400, "invalid_barcode");

    const known = await one<{ id: string; sku: string; name_ar: string; name_en: string }>(
      `select id, sku, name_ar, name_en from products where barcode = $1 and active limit 1`, [code],
    );
    if (known) return ok({ barcode: code, known: true, product: known, fields: {}, sources: [] });

    const fields: Fields = {};
    const sources: { key: string; label: string; url: string; answered: boolean; note?: string }[] = [];

    for (const source of OPEN) {
      const url = source.url(code);
      const data = await getJson(url);
      const answered = Boolean(data && (data.status === 1 || data.status === "success") && data.product);
      sources.push({ key: source.key, label: source.label, url, answered });
      if (!answered) continue;
      const p = data.product as Record<string, unknown>;
      const text = (key: string) => {
        const v = p[key];
        return typeof v === "string" && v.trim() ? v.trim() : null;
      };
      const name = text("product_name") ?? text("product_name_en") ?? text("generic_name");
      if (name) {
        if (arabic.test(name) && !fields.name_ar) fields.name_ar = { value: name, source: source.label, url };
        else if (latin.test(name) && !fields.name_en) fields.name_en = { value: name, source: source.label, url };
      }
      const nameAr = text("product_name_ar");
      if (nameAr && arabic.test(nameAr) && !fields.name_ar) fields.name_ar = { value: nameAr, source: source.label, url };
      const brand = text("brands");
      if (brand && !fields.brand) fields.brand = { value: brand.split(",")[0].trim(), source: source.label, url };
      const categories = text("categories");
      if (categories && !fields.category) fields.category = { value: categories.split(",")[0].trim(), source: source.label, url };
      const quantity = text("quantity");
      if (quantity && !fields.pack_size) fields.pack_size = { value: quantity, source: source.label, url };
      const image = text("image_front_url") ?? text("image_url");
      if (image && /^https?:\/\//i.test(image) && !fields.image) fields.image = { value: image, source: source.label, url };
    }

    // Nothing here carries a price, a tax rate or a stock level, and nothing invents one: those are
    // the shop's own figures and stay empty until the shop enters them.
    return ok({
      barcode: code,
      known: false,
      fields,
      sources,
      filled: Object.keys(fields),
      manual: ["price", "min_stock", "tax_rate", "sku"],
    });
  } catch (err) {
    return handleError(err);
  }
}
