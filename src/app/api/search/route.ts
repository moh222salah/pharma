import { q } from "@/lib/db";
import { ok, requireUser } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * One search across the whole system: items, customers, invoices, suppliers, staff and
 * branches. It answers as you type, so it does one round trip and returns the groups
 * that matched, each with the screen the row belongs to. Nothing is invented: every row
 * comes from a table and every link is a route that exists.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const raw = (url.searchParams.get("q") ?? "").trim();
    const term = raw.slice(0, 60);
    if (term.length < 1) return ok({ q: "", groups: [] });
    const like = `%${term}%`;
    const digits = term.replace(/[^\d]/g, "");

    const products = await q<any>(
      `select id, name_ar, name_en, sku, barcode from products
        where active and (name_ar ilike $1 or name_en ilike $1 or sku ilike $1 or barcode ilike $1)
        order by favourite desc, name_ar limit 6`,
      [like],
    );
    const customers = await q<any>(
      `select id, name, phone from customers where active and (name ilike $1 or phone ilike $1)
        order by name limit 5`,
      [like],
    );
    // Invoices are matched on the serial number only: a free-text match over a million rows
    // is not an instant search.
    const invoices = digits
      ? await q<any>(
          `select s.id, s.serial_no, s.total::text, s.created_at, b.name_ar as branch_ar
             from sales s join branches b on b.id = s.branch_id and not b.is_test
            where s.serial_no::text like $1 || '%'
            order by s.created_at desc limit 6`,
          [digits],
        )
      : [];
    const suppliers = await q<any>(
      `select id, name from suppliers where active and name ilike $1 order by name limit 5`,
      [like],
    );
    const staff = await q<any>(
      `select id, name, email, role from users where voided_at is null and (name ilike $1 or email ilike $1)
        order by name limit 4`,
      [like],
    );
    const branches = await q<any>(
      `select id, name_ar from branches where active and not is_test and name_ar ilike $1 order by code limit 4`,
      [like],
    );

    const groups = [
      {
        key: "products",
        href: "/products",
        items: products.map((p) => ({ id: p.id, label: p.name_ar, sub: `${p.sku}${p.barcode ? " · " + p.barcode : ""}`, href: `/products?q=${encodeURIComponent(p.sku)}` })),
      },
      {
        key: "customers",
        href: "/customers",
        items: customers.map((c) => ({ id: c.id, label: c.name, sub: c.phone ?? "", href: `/customers?q=${encodeURIComponent(c.name)}` })),
      },
      {
        key: "invoices",
        href: "/sales",
        items: invoices.map((s) => ({ id: s.id, label: `#${s.serial_no ?? "—"}`, sub: `${s.total} · ${s.branch_ar ?? ""}`, href: `/receipt/${s.id}` })),
      },
      {
        key: "suppliers",
        href: "/purchases",
        items: suppliers.map((s) => ({ id: s.id, label: s.name, sub: "", href: "/purchases" })),
      },
      {
        key: "staff",
        href: "/users",
        items: staff.map((u) => ({ id: u.id, label: u.name, sub: u.email, href: "/users" })),
      },
      {
        key: "branches",
        href: "/stock",
        items: branches.map((b) => ({ id: b.id, label: b.name_ar, sub: "", href: "/stock" })),
      },
    ].filter((g) => g.items.length);

    return ok({ q: term, groups });
  } catch {
    return ok({ q: "", groups: [] });
  }
}
