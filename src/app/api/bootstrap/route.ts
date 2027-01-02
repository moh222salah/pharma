import { q, one } from "@/lib/db";
import { assertBranch, assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";
import { printablePhone, receiptSettings } from "@/lib/shop-settings";
import { PROFILE_DEFAULT, profileFrom } from "@/lib/shop-profile";

export const dynamic = "force-dynamic";

type Row = {
  id: string; sku: string; barcode: string | null; name_ar: string; name_en: string;
  form: string | null; unit: string | null; tax_rate: string; min_stock: number;
  price: string | null; stock: string; expired_qty: string; batches: any;
  category: string | null; favourite: boolean; sort_order: number | null;
  seasonal_demo: boolean; source_url: string | null; market_price: string | null; market_price_seen_on: string | null;
};

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    const url = new URL(req.url);
    let branchId = url.searchParams.get("branch_id") || user.branch_id || user.active_branch_id || null;
    if (!branchId) {
      // An owner with no chosen branch lands on the branch that actually has stock on the shelf,
      // not on whichever branch sorts first: a cashier that opens on an empty shelf shows a shop
      // where nothing is available and nothing costs anything, which reads as broken.
      const fallback = await one<{ id: string }>(
        `select b.id from branches b
           left join settings s on s.key = 'main_branch'
           left join batches bt on bt.branch_id = b.id and bt.qty_on_hand > 0
          where b.active and not b.is_test
          group by b.id, s.value
          order by (s.value #>> '{}' = b.id::text) desc nulls last, sum(coalesce(bt.qty_on_hand,0)) desc, b.code
          limit 1`);
      branchId = fallback?.id ?? null;
    }
    if (!branchId) return ok({ error: "no_branch" });
    assertBranch(user, branchId);

    const [branch, rows, settings, shift, customers, branches] = await Promise.all([
    one(`select id, code, short_code, name_ar, name_en, address, phone from branches where id = $1`, [branchId]),
    q<Row>(
      `select p.id, p.sku, p.barcode, p.name_ar, p.name_en, p.form, p.unit, p.category, p.favourite, p.sort_order, p.seasonal_demo, p.source_url,
              p.market_price::text, to_char(p.market_price_seen_on,'YYYY-MM-DD') as market_price_seen_on,
              p.tax_rate::text, p.min_stock,
              coalesce(pp.price, (select min(x.price) from product_prices x where x.product_id = p.id))::text as price,
              coalesce(sum(b.qty_on_hand) filter (where (b.expiry_date is null or b.expiry_date >= (now() at time zone 'Africa/Cairo')::date)), 0)::text as stock,
              coalesce(sum(b.qty_on_hand) filter (where b.expiry_date < (now() at time zone 'Africa/Cairo')::date), 0)::text as expired_qty,
              coalesce(json_agg(json_build_object(
                'id', b.id, 'batch_no', b.batch_no,
                'expiry_date', to_char(b.expiry_date, 'YYYY-MM-DD'),
                'qty_on_hand', b.qty_on_hand,
                'expired', b.expiry_date < (now() at time zone 'Africa/Cairo')::date
              ) order by b.expiry_date) filter (where b.id is not null and b.qty_on_hand <> 0), '[]'::json) as batches
         from products p
         left join product_prices pp on pp.product_id = p.id and pp.branch_id = $1
         left join batches b on b.product_id = p.id and b.branch_id = $1
        where p.active
        group by p.id, pp.price
        order by p.sort_order asc nulls last, p.name_ar collate "ar-x-icu"`,
      [branchId],
    ),
    q<{ key: string; value: any }>(`select key, value from settings`),
    one(
      `select id, opened_at, opening_cash::text from shifts where user_id = $1 and status = 'open'`,
      [user.id],
    ),
    q(
      `select c.id, c.name, c.phone,
              coalesce((select sum(case when l.kind = 'charge' then l.amount else -l.amount end)
                          from customer_ledger l where l.customer_id = c.id), 0)::text as balance
         from customers c where c.active order by c.name limit 500`,
    ),
    q(`select id, code, name_ar, name_en from branches where active and not is_test order by sort_index, code`),
    ]);
    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    const profile = map.shop_profile === undefined ? PROFILE_DEFAULT : profileFrom(map.shop_profile);

    return ok({
      branch_id: branchId,
      branch_code: (branch as any)?.short_code || (branch as any)?.code || "",
      pharmacy_code: (map.invoice as any)?.pharmacy_code ?? "PH",
      branch_name_ar: (branch as any)?.name_ar ?? "",
      branch_name_en: (branch as any)?.name_en ?? "",
      currency: profile.currency.code,
      currency_format: profile.currency,
      logo_light: profile.logo.light,
      logo_dark: profile.logo.dark,
      fetched_at: new Date().toISOString(),
      vat_default: Number(map.vat_default ?? 0),
      expiry_warn_days: Number(map.expiry_warn_days ?? 90),
      receipt: receiptSettings(map.receipt),
      // The receipt's contact lines are the owner's switch, and the phone is only carried when it
      // could be dialled: a placeholder four digits never reaches a customer's hand.
      branch_address: (branch as any)?.address ?? null,
      branch_phone: printablePhone((branch as any)?.phone),
      products: rows.map((r) => ({
        id: r.id, sku: r.sku, barcode: r.barcode, name_ar: r.name_ar, name_en: r.name_en,
        category: r.category, favourite: r.favourite,
        form: r.form, unit: r.unit, tax_rate: Number(r.tax_rate), min_stock: r.min_stock,
        // No price is not a price of zero: an item without a selling price keeps null so the card
        // can say it needs one instead of showing 0.00.
        price: r.price == null ? null : Number(r.price),
        stock: Number(r.stock), expired_qty: Number(r.expired_qty ?? 0),
        sort_order: r.sort_order ?? null, seasonal_demo: !!r.seasonal_demo, source_url: r.source_url ?? null,
        market_price: r.market_price == null ? null : Number(r.market_price), market_price_seen_on: r.market_price_seen_on ?? null,
        batches: (r.batches as any[]).map((b) => ({ ...b, qty_on_hand: Number(b.qty_on_hand) })),
      })),
      shift,
      // A device sells on account offline, so the customer list travels with the catalogue.
      customers,
      branches,
    });
  } catch (err) {
    return handleError(err);
  }
}
