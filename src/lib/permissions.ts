/**
 * The permission catalogue: the screens the app really has, and the actions each screen
 * really takes. A cell exists only where the app enforces something, so the matrix on the
 * users screen can never offer a switch that does nothing.
 */
export type ActionKey = "view" | "sell" | "batch" | "prescribe" | "hold" | "request" | "dispense" | "create" | "edit" | "delete" | "price" | "print" | "export";

export const ACTIONS: { key: ActionKey; ar: string; en: string }[] = [
  { key: "view", ar: "عرض", en: "View" },
  { key: "sell", ar: "بيع", en: "Sell" },
  { key: "batch", ar: "التشغيلة", en: "Batch" },
  { key: "prescribe", ar: "الوصفة", en: "Prescription" },
  { key: "hold", ar: "تعليق", en: "Hold" },
  { key: "request", ar: "طلب", en: "Request" },
  { key: "dispense", ar: "صرف مراقب", en: "Dispense" },
  { key: "create", ar: "إضافة", en: "Create" },
  { key: "edit", ar: "تعديل", en: "Edit" },
  { key: "delete", ar: "حذف", en: "Delete" },
  { key: "price", ar: "الأسعار", en: "Prices" },
  { key: "print", ar: "طباعة", en: "Print" },
  { key: "export", ar: "تصدير", en: "Export" },
];

export type Section = {
  id: string;
  ar: string;
  en: string;
  href: string;
  group: "sell" | "stock" | "team" | "admin";
  actions: Partial<Record<ActionKey, string>>;
};

export const SECTIONS: Section[] = [
  { id: "today", ar: "الرئيسية", en: "Home", href: "today", group: "sell", actions: { view: "today.view" } },
  { id: "pos", ar: "الكاشير", en: "Cashier", href: "pos", group: "sell", actions: { view: "pos.view", sell: "pos.sell", batch: "pos.batch", prescribe: "prescriptions.write", hold: "sales.hold", dispense: "controlled.dispense", create: "sales.direct" } },
  { id: "sales", ar: "المبيعات", en: "Sales", href: "sales", group: "sell", actions: { view: "sales.view", export: "sales.export" } },
  { id: "returns", ar: "المرتجعات", en: "Returns", href: "returns", group: "sell", actions: { view: "returns.view", create: "returns.create" } },
  { id: "shifts", ar: "الورديات", en: "Shifts", href: "shifts", group: "sell", actions: { view: "shifts.view", create: "shifts.own", edit: "shifts.own" } },
  { id: "customers", ar: "العملاء", en: "Customers", href: "customers", group: "sell", actions: { view: "customers.view", create: "customers.write", edit: "customers.write" } },
  { id: "tawasul", ar: "تواصل", en: "Team chat", href: "tawasul", group: "team", actions: { view: "chat.view" } },
  { id: "products", ar: "الأصناف", en: "Products", href: "products", group: "stock", actions: { view: "products.read", create: "products.write", edit: "products.write", delete: "products.write", price: "prices.write" } },
  { id: "stock", ar: "المخزون", en: "Stock", href: "stock", group: "stock", actions: { view: "stock.view", create: "stock.receive", edit: "stock.adjust" } },
  { id: "availability", ar: "التوفر", en: "Availability", href: "availability", group: "stock", actions: { view: "availability.view" } },
  { id: "movements", ar: "حركات المخزون", en: "Stock movements", href: "stock/movements", group: "stock", actions: { view: "movements.view" } },
  { id: "expiry", ar: "قريب الانتهاء", en: "Expiry", href: "stock/expiry", group: "stock", actions: { view: "expiry.view" } },
  { id: "transfers", ar: "التحويلات", en: "Transfers", href: "transfers", group: "stock", actions: { view: "transfers.view", create: "transfers.create", edit: "transfers.receive" } },
  { id: "purchases", ar: "المشتريات", en: "Purchases", href: "purchases", group: "stock", actions: { view: "purchases.view", create: "purchases.manage", edit: "purchases.manage", request: "purchases.request" } },
  { id: "labels", ar: "الملصقات", en: "Labels", href: "labels", group: "stock", actions: { view: "labels.view", print: "print.manage" } },
  { id: "controlled", ar: "سجل المراقبة", en: "Controlled register", href: "controlled", group: "admin", actions: { view: "controlled.register" } },
  { id: "reports-stock", ar: "تقرير المخزون", en: "Stock report", href: "reports/stock", group: "stock", actions: { view: "reports.stock" } },
  { id: "reports", ar: "التقارير", en: "Reports", href: "reports", group: "admin", actions: { view: "reports.branch", export: "reports.all" } },
  { id: "integrations", ar: "الربط", en: "Integrations", href: "integrations", group: "admin", actions: { view: "integrations.view", edit: "settings.manage" } },
  { id: "print", ar: "الطباعة", en: "Printing", href: "print", group: "admin", actions: { view: "print.view", print: "print.manage" } },
  { id: "users", ar: "المستخدمون والصلاحيات", en: "Users and roles", href: "users", group: "admin", actions: { view: "users.view", create: "users.manage", edit: "users.manage", delete: "users.manage" } },
  { id: "audit", ar: "سجل الحركات", en: "Audit log", href: "audit", group: "admin", actions: { view: "audit.read", export: "audit.read" } },
  { id: "settings", ar: "الإعدادات", en: "Settings", href: "settings", group: "admin", actions: { view: "settings.manage", edit: "settings.manage" } },
];

/** Every permission the app enforces, once each. */
export const ALL_PERMISSIONS: string[] = Array.from(
  new Set(SECTIONS.flatMap((s) => Object.values(s.actions) as string[])),
);

export const SECTION_BY_ID: Record<string, Section> = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));

export function sectionForHref(href: string): Section | undefined {
  return SECTIONS.find((s) => s.href === href);
}

export function permLabel(perm: string, locale: "ar" | "en"): string {
  for (const s of SECTIONS) {
    for (const [action, p] of Object.entries(s.actions)) {
      if (p === perm) {
        const a = ACTIONS.find((x) => x.key === action);
        return `${s[locale]} · ${a ? a[locale] : action}`;
      }
    }
  }
  return perm;
}

/** The permission that opens a section, used by the navigation and the page guards. */
export function viewPerm(sectionId: string): string {
  return SECTION_BY_ID[sectionId]?.actions.view ?? `${sectionId}.view`;
}

/** The role the app cannot let anyone lock out: it always holds everything. */
export const LOCKED_ROLE = "owner";

/**
 * The only roles that may ring a direct sale: the owner, the system admin and a branch manager.
 * The role itself is the gate, not only the permission - a permission handed to a cashier or to a
 * custom role by hand from the users screen does not open it, and the server refuses the sale
 * rather than trusting the screen that hid the switch.
 */
export const DIRECT_SALE_ROLES: readonly string[] = ["owner", "admin", "manager"];
export const mayRingDirectSale = (role: string, perms: readonly string[]) =>
  DIRECT_SALE_ROLES.includes(role) && perms.includes("sales.direct");

/** Permissions a fresh role starts with when it is created from a template. */
export const ROLE_TEMPLATES: Record<string, string[]> = {
  manager: [
    "today.view", "pos.view", "pos.sell", "sales.view", "returns.view", "returns.create",
    "shifts.view", "shifts.own", "customers.view", "customers.write",
    "products.read", "products.write", "stock.view", "stock.receive", "stock.adjust",
    "availability.view", "movements.view", "expiry.view",
    "transfers.view", "transfers.create", "transfers.receive",
    "purchases.view", "purchases.manage", "labels.view", "reports.branch",
    "integrations.view", "print.view", "print.manage", "audit.read",
    "users.view", "users.manage", "sales.direct",
  ],
  cashier: [
    "today.view", "pos.view", "pos.sell", "sales.view", "customers.view",
    "products.read", "labels.view",
    "shifts.view", "shifts.own", "print.view", "print.manage",
  ],
};
