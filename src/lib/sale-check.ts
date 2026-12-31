import { round2 } from "./money";

/** The device does the till's arithmetic; the books do not take its word for it. These are the
    same sums the till makes, with a piastre of room for each line's rounding. */
export function saleMoneyError(body: any, lines: any[], payments: any[]): string | null {
  const n = (v: unknown) => Number(v ?? 0);
  const off = (a: number, b: number, room = 0.011) => !Number.isFinite(a) || Math.abs(a - b) > room;
  for (const l of lines) {
    if (!Number.isInteger(n(l.qty)) || n(l.unit_price) < 0 || n(l.tax_rate) < 0) return "bad_line";
    if (off(n(l.line_total), round2(n(l.qty) * n(l.unit_price)))) return "total_mismatch";
    if (off(n(l.tax_amount), round2((n(l.qty) * n(l.unit_price) * n(l.tax_rate)) / 100))) return "total_mismatch";
  }
  const room = 0.01 * lines.length + 0.011;
  const subtotal = n(body.subtotal);
  const tax = n(body.tax_total);
  const discount = n(body.discount);
  if (off(subtotal, lines.reduce((s, l) => s + n(l.line_total), 0), room)) return "total_mismatch";
  if (off(tax, lines.reduce((s, l) => s + n(l.tax_amount), 0), room)) return "total_mismatch";
  if (!(discount >= 0) || discount > subtotal + 0.011) return "bad_discount";
  if (off(n(body.total), round2(subtotal + tax - discount), room)) return "total_mismatch";
  if (payments.some((p) => !(n(p.amount) >= 0))) return "total_mismatch";
  if (payments.reduce((s, p) => s + n(p.amount), 0) < n(body.total) - 0.011) return "payment_short";
  return null;
}

/** What actually stays with the shop: money handed over above the total goes back as change, so it
    is not a payment. Taken off the cash first, then off whatever else was offered. */
export function netPayments(payments: { method: string; amount: number }[], total: number) {
  let excess = round2(payments.reduce((s, p) => s + Number(p.amount), 0) - total);
  const out = payments.map((p) => ({ method: p.method, amount: Number(p.amount) }));
  for (const p of [...out].sort((a, b) => Number(b.method === "cash") - Number(a.method === "cash"))) {
    if (excess <= 0) break;
    const take = Math.min(p.amount, excess);
    p.amount = round2(p.amount - take);
    excess = round2(excess - take);
  }
  return out;
}
