import type { PendingSale } from "@/lib/types";
import { fmtDate, fmtTime } from "@/lib/dates";
import { egp } from "@/lib/money";
import { splitName } from "@/lib/names";
import { barcodeSvg } from "@/lib/barcode";

/** The receipt is a document, not a table dump: a header that names the pharmacy and the branch,
    the meta a customer checks at the door, the items Arabic-first with the Latin name beneath,
    the totals with الإجمالي as the largest figure, the way the money arrived, and a QR code
    containing the immutable receipt number so it can be scanned back into the system. */
export function ReceiptBody({
  sale, header, footer, branchName, cashier, methodLabel, tenderedText, changeText,
}: {
  sale: PendingSale;
  header: string;
  footer: string;
  branchName: string;
  cashier: string;
  methodLabel?: string;
  tenderedText?: string;
  changeText?: string;
}) {
  const created = new Date(sale.created_at);
  const serial = sale.receipt_no ?? "—";
  return (
    <div className="receipt" dir="rtl" data-testid="receipt">
      <div className="rc-head">
        <div className="rc-name">{header || "صيدلية"}</div>
        <div className="rc-branch">{branchName}</div>
      </div>

      <div className="rc-meta">
        <span>إيصال</span><span className="rc-strong" dir="ltr">{serial}</span>
        <span>التاريخ</span><span dir="ltr">{fmtDate(created)} · {fmtTime(created)}</span>
        <span>الكاشير</span><span>{cashier}</span>
        {sale.payment_ref ? (<><span className="rc-sub">موافقة الجهاز</span><span className="rc-sub" dir="ltr">{sale.payment_ref}</span></>) : null}
        {sale.prescription_no ? (<><span>روشتة</span><span dir="ltr">{sale.prescription_no}</span></>) : null}
      </div>

      <div className="rc-rule" />

      <div className="rc-items">
        {sale.lines.map((l, i) => {
          const { primary, secondary } = splitName(l.name_snapshot);
          return (
            <div key={i} className="rc-item">
              <div className="rc-item-name">
                <span>{primary}</span>
                {secondary ? <span className="rc-item-latin" dir="ltr">{secondary}</span> : null}
              </div>
              <div className="rc-item-line">
                <span className="rc-qty" dir="ltr">{l.qty} × {egp(l.unit_price, "ar")}</span>
                <span className="rc-amount" dir="ltr">{egp(l.line_total, "ar")}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rc-rule" />

      <div className="rc-totals">
        <Row label="الإجمالي قبل الضريبة" value={egp(sale.subtotal, "ar")} />
        {sale.discount > 0 ? <Row label="خصم" value={egp(-sale.discount, "ar")} /> : null}
        <Row label="الضريبة" value={egp(sale.tax_total, "ar")} />
      </div>
      <div className="rc-grand">
        <span>الإجمالي</span>
        <span dir="ltr">{egp(sale.total, "ar")}</span>
      </div>

      <div className="rc-rule" />

      <div className="rc-pay">
        {methodLabel ? <Row label="طريقة الدفع" value={methodLabel} /> : null}
        {tenderedText ? <Row label="المدفوع" value={tenderedText} /> : null}
        {changeText ? <Row label="الباقي" value={changeText} /> : null}
      </div>

      <div className="rc-barcode">
        {/* A QR code carrying the exact receipt number; it remains available on the offline print path. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {sale.receipt_no ? <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(barcodeSvg(serial))}`} alt={serial} width={160} height={160} /> : null}
        <span dir="ltr">{serial}</span>
      </div>

      <div className="rc-foot">{footer || "شكراً لتعاملكم معنا"}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="rc-row">
      <span>{label}</span>
      <span dir="ltr">{value}</span>
    </div>
  );
}

/** The same receipt as a standalone HTML document, for the print job the counter sends to a
    browser or a thermal printer. It carries the 80mm page rule and nothing from the app shell. */
export function receiptHtml(sale: PendingSale, header: string, footer: string, branchName: string, cashier: string) {
  const created = new Date(sale.created_at);
  const rows = sale.lines.map((l) => {
    const { primary, secondary } = splitName(l.name_snapshot);
    return `<tr><td class="n">${escapeHtml(primary)}${secondary ? `<div class="latin">${escapeHtml(secondary)}</div>` : ""}</td>
      <td class="q" dir="ltr">${l.qty} × ${egp(l.unit_price, "ar")}</td>
      <td class="a" dir="ltr">${egp(l.line_total, "ar")}</td></tr>`;
  }).join("");
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<title>${escapeHtml(header || "صيدلية")} · ${escapeHtml(sale.receipt_no ?? sale.client_id.slice(0, 8))}</title>
<style>
  @page { size: 80mm auto; margin: 3mm; }
  body { font-family: ui-monospace, "Courier New", monospace; font-size: 11px; color: #000; margin: 0; }
  .wrap { width: 74mm; margin: 0 auto; }
  h1 { font-size: 14px; text-align: center; margin: 0; }
  .sub { text-align: center; font-size: 10px; }
  .meta { display: flex; justify-content: space-between; font-size: 10px; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  td { padding: 1.5px 0; vertical-align: top; }
  .n { width: 55%; } .q { width: 25%; text-align: center; } .a { width: 20%; text-align: left; }
  .latin { font-size: 9px; color: #444; }
  .tot { display: flex; justify-content: space-between; font-size: 10px; }
  .grand { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; margin: 3px 0; }
  .rule { border-top: 1px dashed #000; margin: 4px 0; }
  .foot { text-align: center; font-size: 9px; margin-top: 4px; }
  .ref { text-align:center; font-weight:700; font-size:12px; direction:ltr; margin:4px 0; }
  .barcode { text-align:center; margin:6px auto; } .barcode svg { width:38mm; height:38mm; }
</style></head><body><div class="wrap">
<h1>${escapeHtml(header || "صيدلية")}</h1>
<div class="sub">${escapeHtml(branchName)}</div>
<div class="meta"><span>رقم الإيصال</span><span class="ref">${escapeHtml(sale.receipt_no ?? "—")}</span></div>
<div class="meta"><span>${fmtDate(created)} ${fmtTime(created)}</span><span>${escapeHtml(cashier)}</span></div>
<div class="rule"></div>
<table>${rows}</table>
<div class="rule"></div>
<div class="tot"><span>الإجمالي قبل الضريبة</span><span dir="ltr">${egp(sale.subtotal, "ar")}</span></div>
${sale.discount > 0 ? `<div class="tot"><span>خصم</span><span dir="ltr">${egp(-sale.discount, "ar")}</span></div>` : ""}
<div class="tot"><span>الضريبة</span><span dir="ltr">${egp(sale.tax_total, "ar")}</span></div>
<div class="grand"><span>الإجمالي</span><span dir="ltr">${egp(sale.total, "ar")}</span></div>
<div class="rule"></div>
<div class="barcode">${sale.receipt_no ? barcodeSvg(sale.receipt_no) : ""}</div>
<div class="ref">${escapeHtml(sale.receipt_no ?? "—")}</div>
<div class="foot">${escapeHtml(footer || "شكراً لتعاملكم معنا")}</div>
</div></body></html>`;
}

function escapeHtml(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
