export type Locale = "ar" | "en";

export type Branch = {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  address: string | null;
  phone: string | null;
};

export type CatalogProduct = {
  category?: string | null;
  favourite?: boolean;
  id: string;
  sku: string;
  barcode: string | null;
  name_ar: string;
  name_en: string;
  form: string | null;
  unit: string | null;
  tax_rate: number;
  min_stock: number;
  price: number | null;
  sort_order?: number | null;
  seasonal_demo?: boolean;
  source_url?: string | null;
  market_price?: number | null;
  market_price_seen_on?: string | null;
  stock: number;
  expired_qty: number;
  batches: CatalogBatch[];
};

export type CatalogBatch = {
  id: string;
  batch_no: string;
  expiry_date: string;
  qty_on_hand: number;
  expired?: boolean;
};

export type Customer = { id: string; name: string; phone: string | null; balance: string };

export type Catalog = {
  branch_id: string;
  branch_code?: string;
  pharmacy_code?: string;
  branch_name_ar: string;
  branch_name_en: string;
  currency: string;
  /** The shop's money as it is written: code, symbol, decimals and which side the symbol sits on. */
  currency_format?: { code: string; symbol: string; decimals: number; position: "before" | "after" };
  logo_light?: string | null;
  logo_dark?: string | null;
  fetched_at: string;
  vat_default: number;
  expiry_warn_days: number;
  receipt: {
    header_ar: string; header_en: string; footer_ar: string; footer_en: string;
    /** The owner's switches: whether the branch's own address and phone ride on the receipt.
        They travel with the catalogue so an offline device prints the same document as an online one. */
    show_address?: boolean; show_phone?: boolean;
  };
  /** The branch's own contact lines, already filtered to what may be printed. */
  branch_address?: string | null;
  branch_phone?: string | null;
  products: CatalogProduct[];
  customers?: Customer[];
};

export type CartLine = {
  key: string;
  product_id: string;
  batch_id: string | null;
  name_ar: string;
  name_en: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
};

export type Payment = { method: "cash" | "card" | "wallet" | "credit" | "instapay"; amount: number };

export type PendingSale = {
  client_id: string;
  branch_id: string;
  /** Empty for a direct sale: it belongs to the person, not to a drawer. */
  shift_id: string | null;
  /** Set only on a sale the owner or an admin rings outside a shift. */
  direct?: boolean;
  device_id?: string;
  catalog_fetched_at?: string;
  shift_opening_cash?: number;
  shift_opened_at?: string;
  created_at: string;
  created_offline: boolean;
  lines: {
    product_id: string;
    batch_id: string | null;
    name_snapshot: string;
    qty: number;
    unit_price: number;
    tax_rate: number;
    line_total: number;
    tax_amount: number;
  }[];
  payments: Payment[];
  subtotal: number;
  discount: number;
  tax_total: number;
  total: number;
  paid_total: number;
  change_due: number;
  status: "pending" | "synced" | "conflict" | "needs_attention";
  last_error?: string;
  op_id?: string;
  seq?: number;
  type?: string;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  prescription_no?: string | null;
  payment_ref?: string;
  receipt_no?: string;
  redeem_points?: number;
  doctor_name?: string | null;
  server_id?: string;
  error?: string;
  attempts: number;
};
