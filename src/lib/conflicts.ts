import { egp } from "./money";
import { t, type Dict, type Locale } from "./i18n";

export type ConflictRow = {
  client_id: string;
  kind: string;
  detail: any;
  created_at: string;
  product_ar?: string | null;
  product_en?: string | null;
};

/**
 * A conflict is a message to a person, not a payload. This turns the stored detail into
 * the sentence a branch manager can act on: what happened, which number stands, and what
 * to do next. The raw record stays available behind a disclosure for support.
 */
export function describeConflict(locale: Locale, row: ConflictRow): { headline: string; action: string } {
  const key = (k: keyof Dict) => t(locale, k);
  const detail = row.detail ?? {};
  const item = (locale === "ar" ? row.product_ar : row.product_en) || detail.product_name || "";

  if (row.kind === "price") {
    const device = Number(detail.client_price ?? 0);
    const server = Number(detail.server_price ?? 0);
    return {
      headline: `${key("conflict_price_head")} ${item} — ${egp(device, locale)} ${key("conflict_device_price")} · ${egp(server, locale)} ${key("conflict_server_price")}`,
      action: key("conflict_price_action"),
    };
  }
  if (row.kind === "stock") {
    const shortfall = Number(detail.shortfall ?? 0);
    return {
      headline: `${key("conflict_stock_head")} ${item} — ${shortfall} ${key("conflict_shortfall")}`,
      action: key("conflict_stock_action"),
    };
  }
  return { headline: `${key("conflict_other")} ${item}`.trim(), action: key("conflict_other_action") };
}
