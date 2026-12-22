import { q } from "@/lib/db";
import { requireUser, handleError } from "@/lib/api";
import { assertCan } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function csv(rows: Record<string, unknown>[], columns: string[]): string {
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${columns.join(",")}\n${rows.map((r) => columns.map((c) => escape(r[c])).join(",")).join("\n")}\n`;
}

/**
 * The regulatory log: every unit that left a shelf, with the batch it came from and the
 * invoice it was sold on. This is the file a pharmacist produces when an inspector asks where
 * a batch went, so it carries the movement, not a summary of it.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "audit.read");
    const url = new URL(req.url);
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const rows = await q<any>(
      `select s.created_at, s.serial_no, s.status, b.name_ar as branch_ar,
              p.name_ar as item_ar, p.sku, p.barcode,
              bt.batch_no, to_char(bt.expiry_date,'YYYY-MM-DD') as expiry_date,
              sl.qty, sl.unit_price::text, sl.tax_rate::text, sl.tax_amount::text, sl.line_total::text,
              cu.name as customer_name, cu.phone as customer_phone,
              s.created_offline
         from sale_lines sl
         join sales s on s.id = sl.sale_id
         join branches b on b.id = s.branch_id
         join products p on p.id = sl.product_id
         left join batches bt on bt.id = sl.batch_id
         left join customers cu on cu.id = s.customer_id
        where s.status <> 'void'
          and ($1::timestamptz is null or s.created_at >= $1::timestamptz)
          and ($2::timestamptz is null or s.created_at <= $2::timestamptz)
        order by s.created_at desc
        limit 50000`,
      [from, to],
    );
    const text = csv(rows, [
      "created_at", "serial_no", "branch_ar", "item_ar", "sku", "barcode", "batch_no", "expiry_date",
      "qty", "unit_price", "tax_rate", "tax_amount", "line_total", "customer_name", "customer_phone",
      "created_offline", "status",
    ]);
    return new Response(text, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="regulatory-log.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
