import type { PendingSale } from "@/lib/types";
import { fmtDateTime } from "@/lib/dates";
import { egp } from "@/lib/money";
import { splitName } from "@/lib/names";

export function ReceiptBody({
  sale,
  header,
  footer,
  branchName,
  cashier,
}: {
  sale: PendingSale;
  header: string;
  footer: string;
  branchName: string;
  cashier: string;
}) {
  const created = new Date(sale.created_at);
  return (
    <div className="receipt" dir="rtl" data-testid="receipt">
      <div className="text-center">
        <div className="text-sm font-bold">{header || "صيدلية"}</div>
        <div>{branchName}</div>
        <div>{fmtDateTime(created)}</div>
        <div>كاشير: {cashier}</div>
        <div className="mt-1 text-[10px] opacity-70">{sale.client_id.slice(0, 8)}</div>
      </div>
      <div className="my-2 border-t border-dashed border-black/40" />
      {sale.lines.map((l, i) => {
        const { primary, secondary } = splitName(l.name_snapshot);
        return (
          <div key={i} className="mb-1">
            <div>{primary}</div>
            {secondary ? <div className="text-[10px] opacity-70" dir="ltr">{secondary}</div> : null}
            <div className="flex justify-between whitespace-nowrap">
              <span>{l.qty} × {egp(l.unit_price, "ar")}</span>
              <span>{egp(l.line_total, "ar")}</span>
            </div>
          </div>
        );
      })}
      <div className="my-2 border-t border-dashed border-black/40" />
      <Row label="الإجمالي قبل الضريبة" value={egp(sale.subtotal, "ar")} />
      {sale.discount > 0 ? <Row label="خصم" value={egp(-sale.discount, "ar")} /> : null}
      <Row label="الضريبة" value={egp(sale.tax_total, "ar")} />
      <div className="mt-1 flex justify-between text-sm font-bold">
        <span>الإجمالي</span>
        <span>{egp(sale.total, "ar")}</span>
      </div>
      <Row label="المدفوع" value={egp(sale.paid_total, "ar")} />
      <Row label="الباقي" value={egp(sale.change_due, "ar")} />
      <div className="my-2 border-t border-dashed border-black/40" />
      <div className="text-center text-[10px]">{footer || "شكراً لتعاملكم معنا"}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function receiptHtml(sale: PendingSale, header: string, footer: string, branchName: string, cashier: string) {
  const rows = sale.lines
    .map(
      (l) => `<div style="margin-bottom:4px"><div>${escapeHtml(l.name_snapshot)}</div>
      <div style="display:flex;justify-content:space-between"><span>${l.qty} × ${l.unit_price.toFixed(2)}</span><span>${l.line_total.toFixed(2)}</span></div></div>`,
    )
    .join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Receipt</title>
<style>
 @page { size: 80mm auto; margin: 4mm; }
 body { font-family: ui-monospace, "Courier New", monospace; font-size: 11px; width: 72mm; margin: 0 auto; color: #000; }
 .c { text-align: center; } .b { border-top: 1px dashed #000; margin: 6px 0; }
 .r { display: flex; justify-content: space-between; } .tot { font-weight: bold; font-size: 13px; }
</style></head><body>
<div class="c"><div style="font-weight:bold;font-size:13px">${escapeHtml(header)}</div><div>${escapeHtml(branchName)}</div>
<div>${fmtDateTime(sale.created_at)}</div><div>كاشير: ${escapeHtml(cashier)}</div>
<div style="font-size:9px;opacity:.7">${sale.client_id.slice(0, 8)}</div></div>
<div class="b"></div>${rows}<div class="b"></div>
<div class="r"><span>الإجمالي قبل الضريبة</span><span>${sale.subtotal.toFixed(2)}</span></div>
${sale.discount ? `<div class="r"><span>خصم</span><span>-${sale.discount.toFixed(2)}</span></div>` : ""}
<div class="r"><span>الضريبة</span><span>${sale.tax_total.toFixed(2)}</span></div>
<div class="r tot"><span>الإجمالي</span><span>${sale.total.toFixed(2)}</span></div>
<div class="r"><span>المدفوع</span><span>${sale.paid_total.toFixed(2)}</span></div>
<div class="r"><span>الباقي</span><span>${sale.change_due.toFixed(2)}</span></div>
<div class="b"></div><div class="c" style="font-size:10px">${escapeHtml(footer)}</div>
</body></html>`;
}

function escapeHtml(value: string) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
