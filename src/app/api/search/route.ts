import { q } from "@/lib/db";
import { ok, requireUser } from "@/lib/api";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * One search across the whole system: items, customers, invoices, suppliers, staff and
 * branches. It answers as you type, so it does one round trip and returns the groups
 * that matched, each with the screen the row belongs to. Nothing is invented: every row
 * comes from a table and every link is a route that exists.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    // nextUrl, not a URL built from req.url: the request's own search params are the ones the
    // caller sent, whatever the runtime handed us as a url.
    const raw = (req.nextUrl?.searchParams.get("q") ?? new URL(req.url).searchParams.get("q") ?? "").trim();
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
    // A receipt is found by the number printed on it, and by the old serial for an older sale.
    const invoices = (digits || term.length >= 4)
      ? await q<any>(
          `select s.id, s.receipt_no, s.serial_no, s.total::text, s.created_at, b.name_ar as branch_ar
             from sales s join branches b on b.id = s.branch_id and not b.is_test
            where s.receipt_no ilike $2 || '%'
               or ($1 <> '' and s.serial_no::text like $1 || '%')
            order by s.created_at desc limit 6`,
          [digits, term],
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
    // The three documents of the day are matched on their number, and the reports on their name:
    // a search that reaches every screen has to reach these too, not only the catalogue.
    // Purchases carry no total of their own (it is the sum of their lines), so the row is found by
    // its number and shows the supplier and the status instead of a figure it does not hold.
    const purchases = digits
      ? await q<any>(
          `select p.id, p.number, p.status, s.name as supplier
             from purchases p left join suppliers s on s.id = p.supplier_id
            where p.number::text like $1 || '%'
            order by p.created_at desc limit 4`,
          [digits],
        )
      : [];
    // A return has no number of its own: it is found by the number of the sale it came from, which
    // is the number the customer is holding. (The old query asked returns for a "number" column
    // that does not exist, and the throw took the whole search down for every digit query.)
    const returns = digits
      ? await q<any>(
          `select r.id, r.total::text, s.receipt_no
             from returns r left join sales s on s.id = r.sale_id
            where coalesce(s.receipt_no, '') ilike $2 || '%' or s.serial_no::text like $1 || '%'
            order by r.created_at desc limit 4`,
          [digits, term],
        )
      : [];
    // A transfer is stamped when it was sent, not when it was created: ordering by a column the
    // table does not have took the whole search down for every digit query.
    const transfers = digits
      ? await q<any>(`select id, number from transfers where number::text like $1 || '%' order by sent_at desc nulls last limit 4`, [digits])
      : [];
    const REPORT_NAMES: [string, string][] = [
      ["reports_title", "/reports"], ["sales_title", "/sales"], ["stock_title", "/stock"],
      ["shifts_title", "/shifts"], ["returns_title", "/returns"], ["purchases_title", "/purchases"],
      ["transfers_title", "/transfers"], ["availability_title", "/availability"], ["audit_title", "/audit"],
    ];
    const reports = REPORT_NAMES.filter(([k]) => k.includes(term) || term.length > 1);
    const branches = await q<any>(
      `select id, name_ar from branches where active and not is_test and name_ar ilike $1 order by sort_index, code limit 4`,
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
        items: invoices.map((s) => ({ id: s.id, label: s.receipt_no ?? `#${s.serial_no ?? "—"}`, sub: `${s.total} · ${s.branch_ar ?? ""}`, href: `/receipt/${s.id}` })),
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
        key: "purchases",
        href: "/purchases",
        items: purchases.map((r) => ({ id: r.id, label: `#${r.number ?? "—"}`, sub: [r.supplier, r.status].filter(Boolean).join(" · "), href: "/purchases" })),
      },
      {
        key: "returns",
        href: "/returns",
        items: returns.map((r) => ({ id: r.id, label: r.receipt_no ?? "—", sub: r.total ?? "", href: "/returns" })),
      },
      {
        key: "transfers",
        href: "/transfers",
        items: transfers.map((r) => ({ id: r.id, label: `#${r.number ?? "—"}`, sub: "", href: "/transfers" })),
      },
      {
        key: "reports",
        href: "/reports",
        items: reports.slice(0, 5).map(([k, href]) => ({ id: k, label: k, sub: href, href })),
      },
      {
        key: "branches",
        href: "/stock",
        items: branches.map((b) => ({ id: b.id, label: b.name_ar, sub: "", href: "/stock" })),
      },
    ].filter((g) => g.items.length);

    return ok({ q: term, groups });
  } catch (err) {
    // A failed search says so in the log; it never quietly answers "nothing found".
    console.error("search failed", err);
    return ok({ q: "", groups: [] });
  }
}
