import { q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { handleError, ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Search permission-filtered pharmacy records and return links to their owning screens. */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "products.read");
    assertCan(user, "pos.sell");
    const url = new URL(req.url);
    const term = (url.searchParams.get("q") ?? "").trim().slice(0, 60);
    const locale = url.searchParams.get("locale") === "en" ? "en" : "ar";
    if (!term) return ok({ q: "", groups: [] });
    const like = `%${term}%`;
    const digits = term.replace(/\D/g, "");
    const isOwner = user.role === "owner";
    const branchId = user.branch_id ?? null;

    const [products, customers, invoices, batches] = await Promise.all([
      q<any>(
        `select id, name_ar, name_en, sku, barcode from products
          where active and (name_ar ilike $1 or name_en ilike $1 or sku ilike $1 or coalesce(barcode,'') ilike $1)
          order by favourite desc, name_ar limit 6`, [like]),
      q<any>(
        `select id, name, phone from customers where active and (name ilike $1 or coalesce(phone,'') ilike $1)
          order by name limit 5`, [like]),
      digits ? q<any>(
        `select s.id, s.serial_no, s.total::text, s.created_at, b.name_ar as branch_ar
           from sales s join branches b on b.id = s.branch_id and not b.is_test
          where s.serial_no::text like $1 || '%'
            and ($2::boolean or s.branch_id = $3::uuid)
          order by s.created_at desc limit 6`, [digits, isOwner, branchId]) : Promise.resolve([]),
      q<any>(
        `select b.id, b.batch_no, to_char(b.expiry_date,'YYYY-MM-DD') as expiry_date, b.qty_on_hand, p.name_ar, p.name_en
           from batches b join products p on p.id = b.product_id
           join branches br on br.id = b.branch_id and not br.is_test
          where ($2::boolean or b.branch_id = $3::uuid)
            and (b.batch_no ilike $1 or p.name_ar ilike $1 or p.name_en ilike $1 or coalesce(p.barcode,'') ilike $1)
          order by b.expiry_date asc limit 5`, [like, isOwner, branchId]),
    ]);

    const suppliers = user.role === "cashier" ? [] : await q<any>(
      `select id, name from suppliers where active and name ilike $1 order by name limit 5`, [like]);
    const staff = user.role === "owner" ? await q<any>(
      `select id, name, email, role from users where voided_at is null and (name ilike $1 or email ilike $1) order by name limit 4`, [like]) : [];
    const branches = user.role === "owner" ? await q<any>(
      `select id, name_ar from branches where active and not is_test and name_ar ilike $1 order by code limit 4`, [like]) : [];

    const groups = [
      { key: "products", href: "/products", items: products.map((p) => ({ id: p.id, label: locale === "ar" ? p.name_ar : p.name_en, sub: `${p.sku}${p.barcode ? " · " + p.barcode : ""}`, href: `/products?q=${encodeURIComponent(p.sku)}` })) },
      { key: "customers", href: "/customers", items: customers.map((c) => ({ id: c.id, label: c.name, sub: c.phone ?? "", href: `/customers?q=${encodeURIComponent(c.name)}` })) },
      { key: "invoices", href: "/sales", items: invoices.map((s) => ({ id: s.id, label: `#${s.serial_no ?? "—"}`, sub: `${s.total} · ${s.branch_ar ?? ""}`, href: `/receipt/${s.id}` })) },
      { key: "batches", href: "/stock", items: batches.map((b) => ({ id: b.id, label: locale === "ar" ? b.name_ar : b.name_en, sub: `${b.batch_no} · ${b.qty_on_hand} · ${b.expiry_date}`, href: `/stock?q=${encodeURIComponent(b.batch_no)}` })) },
      { key: "suppliers", href: "/purchases", items: suppliers.map((s) => ({ id: s.id, label: s.name, sub: "", href: "/purchases" })) },
      { key: "staff", href: "/users", items: staff.map((u) => ({ id: u.id, label: u.name, sub: u.email, href: "/users" })) },
      { key: "branches", href: "/stock", items: branches.map((b) => ({ id: b.id, label: b.name_ar, sub: "", href: "/stock" })) },
    ].filter((g) => g.items.length);
    return ok({ q: term, groups });
  } catch (error) {
    return handleError(error);
  }
}
