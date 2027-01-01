import Link from "next/link";
import { methodLabel } from "@/lib/labels";
import { fmtDateTime } from "@/lib/dates";
import { notFound } from "next/navigation";
import { one, q } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isLocale, t, type Locale } from "@/lib/i18n";
import { egp } from "@/lib/money";
import { PrintButton } from "@/components/PrintButton";
import { receiptContact } from "@/lib/shop-settings";
import { shopSettings } from "@/lib/shop-settings-server";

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
    `select s.*, u.name as cashier, du.name as direct_by_name, b.name_ar as branch_ar, b.address, b.phone
       from sales s left join users u on u.id = s.cashier_id
       left join users du on du.id = s.direct_by
       left join branches b on b.id = s.branch_id
      where s.id = $1`,
    [id],
  );
  if (!sale) notFound();
  if (user.role !== "owner" && user.branch_id !== sale.branch_id) notFound();

  // The same document the till prints: one set of switches decides what rides on it, so the page a
  // manager opens later and the paper in the customer's hand never disagree.
  const shop = await shopSettings();
  const contact = receiptContact(shop.receipt, { address: sale.address, phone: sale.phone });

  const lines = await q<any>(`select * from sale_lines where sale_id = $1 order by name_snapshot`, [id]);
  const payments = await q<any>(`select method, amount::text from sale_payments where sale_id = $1`, [id]);

  return (
    <div className="mx-auto max-w-sm p-4">
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={`/${safe}/sales`} className="text-sm text-muted">← {t(safe, "nav_sales")}</Link>
        <PrintButton label={t(safe, "print_receipt")} />
      </div>
      <div className="receipt receipt-paper rounded-xl border border-dashed border-black/15 p-4" data-testid="receipt-card">
        <div className="text-center">
          {shop.receipt.header_ar ? <div className="text-[13px] font-bold">{shop.receipt.header_ar}</div> : null}
          {/* The code the sale was issued under, not the branch's code today. */}
          <div className="text-sm font-bold">{sale.branch_ar} <span dir="ltr">· {sale.branch_code ?? ""}</span></div>
          {contact.address ? <div className="text-[11px]">{contact.address}</div> : null}
          {contact.phone ? <div className="text-[11px]" dir="ltr">{contact.phone}</div> : null}
          <div className="text-[11px]">{fmtDateTime(sale.created_at)}</div>
          {/* A direct sale names the person who rang it, not a role: the same words the till printed. */}
          <div className="text-[11px]">
            {sale.direct ? `بيع مباشر: ${sale.direct_by_name ?? sale.cashier ?? "—"}` : `كاشير: ${sale.cashier ?? "—"}`}
          </div>
          {/* The sale's one number, the same one the cashier made and the barcode carries. */}
          <div className="mt-1 text-[11px] font-bold" dir="ltr">{sale.receipt_no ?? `#${sale.serial_no ?? "—"}`}</div>
          <img className="mx-auto mt-1" src={`/api/receipt/barcode?d=${encodeURIComponent(sale.receipt_no ?? String(sale.serial_no ?? ""))}`} alt={sale.receipt_no ?? ""} width={220} height={48} />
          <div className="mt-0.5 font-mono text-[9px] opacity-50">{sale.id.slice(0, 8)}</div>
        </div>
        <div className="my-2 border-t border-dashed border-black/30" />
        {lines.map((l) => (
          <div key={l.id} className="mb-1">
            <div>{l.name_snapshot}</div>
            <div className="rc-item-line flex justify-between"><span>{l.qty} × {egp(l.unit_price, "ar")}</span><span>{egp(l.line_total, "ar")}</span></div>
          </div>
        ))}
        <div className="my-2 border-t border-dashed border-black/30" />
        <Row label={t(safe, "subtotal")} value={egp(sale.subtotal, "ar")} />
        {Number(sale.discount) > 0 ? <Row label={t(safe, "discount")} value={egp(-sale.discount, "ar")} /> : null}
        <Row label={t(safe, "tax")} value={egp(sale.tax_total, "ar")} />
        <div className="rc-grand mt-1 flex justify-between text-sm font-bold"><span>{t(safe, "total")}</span><span>{egp(sale.total, "ar")}</span></div>
        {payments.map((p, i) => <Row key={i} label={methodLabel("ar", p.method)} value={egp(payments.length === 1 && p.method === "cash" ? sale.paid_total : p.amount, "ar")} />)}
        <Row label={t(safe, "change_due")} value={egp(sale.change_due, "ar")} />
        <div className="my-2 border-t border-dashed border-black/30" />
        <div className="text-center text-[10px]">{shop.receipt.footer_ar || "شكراً لتعاملكم معنا"}</div>
      </div>
    </div>
  );
}

/** One money line. The class is the hook the print sheet uses: at 72mm the label must not break and
 *  the amount must not lose a digit, and both are decided by that class rather than by luck. */
function Row({ label, value }: { label: string; value: string }) {
  return <div className="rc-row flex justify-between"><span>{label}</span><span>{value}</span></div>;
}

