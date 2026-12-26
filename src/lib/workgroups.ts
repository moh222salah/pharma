/**
 * The permission catalogue read by the work, not by the screen.
 *
 * The editor's grid answers "what can this person open"; this answers "what is this person
 * allowed to do at the counter", which is the question a pharmacist, an inspector or the owner
 * actually asks. Every permission the app enforces appears in exactly one group, so the counts
 * add up to the catalogue, and a permission that is required but not built yet is listed with
 * `pending` so the editor can show it as under construction instead of hiding it.
 */
export type WorkGroup = {
  id: string;
  ar: string;
  en: string;
  perms: { key: string; ar: string; en: string; pending?: boolean }[];
};

export const WORK_GROUPS: WorkGroup[] = [
  {
    id: "sell",
    ar: "البيع على الكاشير",
    en: "Selling at the counter",
    perms: [
      { key: "today.view", ar: "يفتح الشاشة الرئيسية؛ أرقام الفلوس عليها تظل محجوبة بدون تقارير الفرع", en: "Opens the home screen; its money blocks stay shut without branch reports" },
      { key: "pos.view", ar: "يفتح شاشة الكاشير", en: "Opens the till" },
      { key: "pos.sell", ar: "يبيع ويطبع الإيصال", en: "Rings a sale and prints the receipt" },
      { key: "sales.view", ar: "يشوف فواتير الفرع، ومنها يبدأ المرتجع", en: "Sees the branch's invoices, which is how a return is started" },
      { key: "sales.export", ar: "يصدّر الفواتير كملف", en: "Exports invoices as a file" },
    ],
  },
  {
    id: "prescriptions",
    ar: "الوصفة الطبية",
    en: "Prescriptions",
    perms: [
      { key: "prescriptions.write", ar: "يسجّل وصفة: الطبيب والمريض ورقم الوصفة، ويعلّم الفاتورة بأنها بصريحة", en: "Records a prescription — prescriber, patient, number — and marks the invoice prescription-backed" },
      { key: "sales.hold", ar: "يعلّق فاتورة في نص البيع ويرجع لها", en: "Holds an invoice mid-sale and comes back to it" },
    ],
  },
  {
    id: "batch",
    ar: "التشغيلة والصلاحية عند الصرف",
    en: "Batch and expiry at the counter",
    perms: [
      { key: "pos.batch", ar: "يختار التشغيلة عند الصرف؛ والأقدم انتهاءً أولاً، والمهتلكة يرفضها الخادم", en: "Picks the batch at the counter; earliest expiry first, and the server refuses an expired batch" },
      { key: "expiry.view", ar: "يشوف اللي قرب ينتهي في فرعه", en: "Sees what is near expiry in their branch" },
    ],
  },
  {
    id: "controlled",
    ar: "الأدوية المراقبة والمخدرة",
    en: "Controlled and narcotic items",
    perms: [
      { key: "controlled.dispense", ar: "يصرف صنفاً مراقباً أو مخدراً، وكل صرف يتسجل في سجل المراقبة", en: "Dispenses a controlled or narcotic item; every dispense writes to the register" },
      { key: "controlled.register", ar: "يقرأ سجل المراقبة لفرعه", en: "Reads the controlled register for their branch" },
    ],
  },
  {
    id: "returns",
    ar: "المرتجعات والاستبدال",
    en: "Returns and exchanges",
    perms: [
      { key: "returns.view", ar: "يشوف المرتجعات وحالتها", en: "Sees returns and where each one stands" },
      { key: "returns.create", ar: "يرفع مرتجع على فاتورة مبيعة بالسبب", en: "Raises a return against a sold invoice, with the reason" },
    ],
  },
  {
    id: "stock",
    ar: "المخزون بين الفروع",
    en: "Stock across branches",
    perms: [
      { key: "availability.view", ar: "يشوف توفر الصنف في الفروع، للقراءة فقط", en: "Sees where an item is available across branches, read-only" },
      { key: "products.read", ar: "يشوف الصنف وسعره ومخزونه", en: "Sees an item, its price and its stock" },
      { key: "products.write", ar: "يضيف صنفاً ويعدّل بياناته", en: "Adds an item and edits its details" },
      { key: "prices.write", ar: "يحدد سعر البيع", en: "Sets the selling price" },
      { key: "stock.view", ar: "يشوف أرصدة المخزون وقيمتها", en: "Sees stock balances and their value" },
      { key: "stock.receive", ar: "يستلم بضاعة على التشغيلات", en: "Receives goods into batches" },
      { key: "stock.adjust", ar: "يعدّل رصيداً بالجرد", en: "Adjusts a balance by a stock count" },
      { key: "movements.view", ar: "يشوف حركة المخزون", en: "Sees stock movements" },
      { key: "transfers.view", ar: "يشوف التحويلات بين الفروع", en: "Sees transfers between branches" },
      { key: "transfers.create", ar: "يرفع طلب تحويل؛ ولا ينقل مخزون بنفسه", en: "Raises a transfer request; does not move stock" },
      { key: "transfers.receive", ar: "يستلم تحويلاً ويدخله للمخزون", en: "Receives a transfer into stock" },
      { key: "labels.view", ar: "يطبع ملصق الصنف", en: "Prints an item label" },
      { key: "reports.stock", ar: "يشوف تقرير المخزون: الكميات والنواقص وقرب الانتهاء، بدون أرقام فلوس", en: "Sees the stock report — units, shortages and near-expiry — without money figures" },
    ],
  },
  {
    id: "purchases",
    ar: "المشتريات وطلبات الشراء",
    en: "Purchases and purchase requests",
    perms: [
      { key: "purchases.view", ar: "يشوف المشتريات وحالتها", en: "Sees purchases and their state" },
      { key: "purchases.request", ar: "يرفع طلب شراء؛ ولا يستلم بضاعة ولا يحدد سعراً", en: "Raises a purchase request; does not receive goods or set a price" },
      { key: "purchases.manage", ar: "ينشئ أمر شراء ويستلم البضاعة ويحدد أسعارها", en: "Creates a purchase, receives the goods and sets their cost" },
    ],
  },
  {
    id: "patients",
    ar: "المرضى والاستشارة",
    en: "Patients and counselling",
    perms: [
      { key: "customers.view", ar: "يبحث عن مريض ويشوف تاريخ شرائه للاستشارة", en: "Finds a patient and reads their purchase history for counselling" },
      { key: "customers.write", ar: "يضيف مريضاً ويعدّل بياناته", en: "Adds a patient and edits their details" },
    ],
  },
  {
    id: "shift",
    ar: "الوردية والتقارير",
    en: "Shift and reports",
    perms: [
      { key: "shifts.view", ar: "يشوف الورديات", en: "Sees shifts" },
      { key: "shifts.own", ar: "يفتح ويقفل ورديته هو فقط", en: "Opens and closes their own shift only" },
      { key: "reports.branch", ar: "يشوف تقارير الفرع، ومنها أرقام الفلوس وقيمة المخزون", en: "Sees branch reports, including money and stock value" },
      { key: "reports.all", ar: "يشوف تقارير كل الفروع ويصدّرها", en: "Sees every branch's reports and exports them" },
      { key: "print.view", ar: "يشوف طابور الطباعة", en: "Sees the print queue" },
      { key: "print.manage", ar: "يعيد طباعة إيصال", en: "Reprints a receipt" },
    ],
  },
  {
    id: "admin",
    ar: "الإدارة والصلاحيات",
    en: "Administration",
    perms: [
      { key: "users.view", ar: "يشوف المستخدمين وأدوارهم", en: "Sees users and their roles" },
      { key: "users.manage", ar: "يضيف مستخدماً ويغيّر دوره وصلاحياته", en: "Adds a user and changes their role and permissions" },
      { key: "audit.read", ar: "يقرأ سجل الحركات ويصدّره", en: "Reads and exports the audit log" },
      { key: "integrations.view", ar: "يشوف الربط بالخدمات الخارجية", en: "Sees the connections to outside services" },
      { key: "settings.manage", ar: "يغيّر إعدادات المحل والضريبة والفاتورة", en: "Changes the shop, tax and invoice settings" },
    ],
  },
];

/** The permissions this build does not enforce yet: listed, counted, and never grantable. */
export const PENDING_PERMISSIONS: string[] = WORK_GROUPS.flatMap((g) => g.perms.filter((p) => p.pending).map((p) => p.key));

export function workGroupOf(perm: string): WorkGroup | undefined {
  return WORK_GROUPS.find((g) => g.perms.some((p) => p.key === perm));
}
