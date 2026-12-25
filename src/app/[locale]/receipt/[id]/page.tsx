import Link from "next/link";
import { methodLabel } from "@/lib/labels";
import { fmtDateTime } from "@/lib/dates";
import { notFound } from "next/navigation";
import { one, q } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { egp } from "@/lib/money";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const safe: Locale = isLocale(locale) ? locale : "ar";
  const user = await getSessionUser();
  if (!user) notFound();

  const sale = await one<any>(
    `select s.*, u.name as cashier, b.name_ar as branch_ar, b.address, b.phone
       from sales s left join users u on u.id = s.cashier_id left join branches b on b.id = s.branch_id
      where s.id = $1`,
    [id],
  );
  if (!sale) notFound();
  if (user.role !== "owner" && user.branch_id !== sale.branch_id) notFound();

  const lines = await q<any>(`select * from sale_lines where sale_id = $1 order by name_snapshot`, [id]);
  const payments = await q<any>(`select method, amount::text from sale_payments where sale_id = $1`, [id]);

  return (
    <div className="mx-auto max-w-sm p-4">
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={`/${safe}/sales`} className="text-sm text-muted">← {t(safe, "nav_sales")}</Link>
        <PrintButton label={t(safe, "print_receipt")} />
      </div>
      <div className="receipt receipt-paper rounded-xl border border-dashed border-black/15 p-4">
        <div className="text-center">
          <div className="text-sm font-bold">{sale.branch_ar}</div>
          <div className="text-[11px]">{sale.address ?? ""} {sale.phone ?? ""}</div>
          <div className="mt-1 font-mono text-xs font-bold" dir="ltr" data-testid="receipt-number">{sale.receipt_no ?? `#${sale.serial_no ?? "—"}`}</div>\n          <div className="text-[11px]">{fmtDateTime(sale.created_at)}</div>
          <div className="text-[11px]">كاشير: {sale.cashier ?? "—"}</div>
          <div className="mt-1 font-mono text-xs font-bold" dir="ltr" data-testid="receipt-number">{sale.receipt_no ?? `#${sale.serial_no ?? sale.id.slice(0, 8)}`}</div>
        </div>
        <div className="my-2 border-t border-dashed border-black/30" />
        {lines.map((l) => (
          <div key={l.id} className="mb-1">
            <div>{l.name_snapshot}</div>
            <div className="flex justify-between"><span>{l.qty} × {egp(l.unit_price, "ar")}</span><span>{egp(l.line_total, "ar")}</span></div>
          </div>
        ))}
        <div className="my-2 border-t border-dashed border-black/30" />
        <Row label={t(safe, "subtotal")} value={egp(sale.subtotal, "ar")} />
        {Number(sale.discount) > 0 ? <Row label={t(safe, "discount")} value={egp(-sale.discount, "ar")} /> : null}
        <Row label={t(safe, "tax")} value={egp(sale.tax_total, "ar")} />
        <div className="mt-1 flex justify-between text-sm font-bold"><span>{t(safe, "total")}</span><span>{egp(sale.total, "ar")}</span></div>
        {payments.map((p, i) => <Row key={i} label={methodLabel("ar", p.method)} value={egp(p.amount, "ar")} />)}
        <Row label={t(safe, "change_due")} value={egp(sale.change_due, "ar")} />
        <div className="my-2 border-t border-dashed border-black/30" />
        <div className="my-2 text-center">\n          {sale.receipt_no ? <img src={`/api/receipt/barcode?d=${encodeURIComponent(sale.receipt_no)}`} alt={sale.receipt_no} width={220} height={48} /> : null}\n          <div className="font-mono text-xs" dir="ltr">{sale.receipt_no ?? `#${sale.serial_no ?? "—"}`}</div>\n        </div>\n        <div className="text-center text-[10px]">شكراً لتعاملكم معنا</div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span>{label}</span><span>{value}</span></div>;
}

