# دور الصيدلي · The pharmacist role

Built from what a pharmacist does at the counter, grouped by that work rather than by the menu the
app happens to have. Every cell below names a permission the app enforces; a permission that does
not exist yet is listed under **to build** and is not granted until it does.

The role holds **25 of 41** permissions and all 25 are enforced by the app. `pos.batch` refuses an
expired batch by name and a named batch from a role without it; `prescriptions.write` refuses a
prescription from a role that cannot record one; `sales.hold` parks an invoice and resumes it;
`purchases.request` lets a requester create a draft while only a manager orders or receives; and
`controlled.dispense` / `controlled.register` write and read the controlled register, with
`controlled_requires_approval` deciding whether a dispense waits for a second hand.

## 1. البيع على الكاشير · Selling at the counter — 4

| Permission | عربي | English |
| --- | --- | --- |
| `today.view` | يفتح الشاشة الرئيسية؛ أرقام الفلوس عليها محجوبة لأنها تحتاج `reports.branch` وهو لا يملكها | Opens the home screen; its money blocks stay shut because they need `reports.branch`, which this role does not hold |
| `pos.view` | يفتح الكاشير | Opens the till |
| `pos.sell` | يبيع ويطبع الإيصال | Rings a sale and prints the receipt |
| `sales.view` | يشوف فواتير فرعه، ومنها يرجع صنف | Sees his branch's invoices, which is how a return is started |

## 2. الوصفة الطبية · Prescriptions — 2

| Permission | عربي | English |
| --- | --- | --- |
| `prescriptions.write` | يسجّل وصفة: الطبيب والمريض ورقم الوصفة، ويعلّم الفاتورة بأنها بصريحة | Records a prescription — prescriber, patient, prescription number — and marks the invoice as prescription-backed |
| `sales.hold` | يعلّق فاتورة في نص البيع ويرجع لها | Holds an invoice mid-sale and comes back to it |

**built:** the two fields were on the till for everyone and went out with every sale; the server now
refuses a prescription from a role without the permission (`403 prescription_forbidden`), and the cart
panel states the reason instead of showing two inputs that fail at the end. A held invoice is parked
on the device (up to twenty) with a list to resume it; holding used to empty the cart and lose it.

## 3. التشغيلة والصلاحية عند الصرف · Batch and expiry at the counter — 2

| Permission | عربي | English |
| --- | --- | --- |
| `pos.batch` | يختار التشغيلة عند الصرف، والأقدم انتهاءً أولاً، والمهتلكة مرفوضة | Picks the batch at the counter, earliest expiry first, and an expired batch is refused |
| `expiry.view` | يشوف اللي قرب ينتهي في فرعه | Sees what is near expiry in his branch |

**built:** the server refuses an expired batch by name (`409 batch_expired`) instead of quietly
swapping in another box, and refuses any named batch from a role without `pos.batch`
(`403 batch_choice_forbidden`) while FEFO still sells. The till offers no expired batch and, for a
role without the permission, says so on the line instead of hiding the control.

## 4. الأدوية المراقبة والمخدرة · Controlled and narcotic items — 2

| Permission | عربي | English |
| --- | --- | --- |
| `controlled.dispense` | يصرف صنفاً مراقباً أو مخدراً، وكل صرف يتسجل في سجل المراقبة | Dispenses a controlled or narcotic item, and every dispense writes to the controlled register |
| `controlled.register` | يقرأ سجل المراقبة لفرعه | Reads the controlled register for his branch |

**built:** `products.controlled` (`none | controlled | narcotic`), the `controlled_register` table, and
`settings.controlled_requires_approval` (off). A controlled line without the permission is refused by
name (`403 controlled_forbidden:<item>`); with the setting on it waits (`409 controlled_needs_approval`).
The register screen reads the dispenses for the reader's branch and the nav shows it to that role only.

## 5. المرتجعات والاستبدال · Returns and exchanges — 2

| Permission | عربي | English |
| --- | --- | --- |
| `returns.view` | يشوف المرتجعات وحالتها | Sees returns and where each one stands |
| `returns.create` | يرفع مرتجع على فاتورة مبيعة بالسبب | Raises a return against a sold invoice, with the reason |

He does not approve his own return above the cashier limit: above it the return goes for approval,
the same path a cashier's does. Approving is not a pharmacist permission.

## 6. المخزون بين الفروع · Stock across branches — 5

| Permission | عربي | English |
| --- | --- | --- |
| `availability.view` | يشوف توفر الصنف في الفروع، للقراءة فقط | Sees where an item is available across branches, read-only |
| `products.read` | يشوف الصنف وسعره ومخزونه في فرعه | Sees an item, its price and its stock at his branch |
| `transfers.view` | يشوف التحويلات | Sees transfers |
| `transfers.create` | يرفع طلب تحويل؛ ولا ينقل مخزون بنفسه | Raises a transfer request; does not move stock himself |
| `labels.view` | يطبع ملصق الصنف | Prints an item label |

He does not hold `transfers.receive` and does not hold `stock.view`, so no stock figure screen and no
receiving.

## 7. طلبات الشراء · Purchase requests — 2

| Permission | عربي | English |
| --- | --- | --- |
| `purchases.view` | يشوف المشتريات وحالتها | Sees purchases and their state |
| `purchases.request` | يرفع طلب شراء؛ ولا يستلم بضاعة ولا يحدد سعراً | Raises a purchase request; does not receive goods and does not set a price |

**built:** the status is decided from the permission — a manager creates an `ordered` purchase, a
requester creates a `draft`, and receiving stays with the manager. The request is stored as `draft`
because the table's CHECK constraint has no `requested` state; the screen reads «طلب شراء (مسودة)».

## 8. المرضى والاستشارة · Patients and counselling — 2

| Permission | عربي | English |
| --- | --- | --- |
| `customers.view` | يبحث عن مريض ويشوف تاريخ شرائه للاستشارة | Finds a patient and reads their purchase history for counselling |
| `customers.write` | يضيف مريضاً ويعدّل بياناته | Adds a patient and edits their details |

## 9. الوردية والتقارير · His shift and his reports — 4

| Permission | عربي | English |
| --- | --- | --- |
| `shifts.view` | يشوف الورديات | Sees shifts |
| `shifts.own` | يفتح ويقفل ورديته هو فقط | Opens and closes his own shift only |
| `print.view` | يشوف طابور الطباعة | Sees the print queue |
| `print.manage` | يعيد طباعة إيصال | Reprints a receipt |

His reports are the shift he closed, the expiry list he already has, and the controlled register. The
money reports stay behind `reports.branch`, which he does not hold.

## ما لا يفعله الصيدلي · What he explicitly cannot do — 0

`users.view` · `users.manage` · `prices.write` · `products.write` · `stock.view` · `stock.receive` ·
`stock.adjust` · `movements.view` · `transfers.receive` · `purchases.manage` · `reports.branch` ·
`reports.all` · `sales.export` · `integrations.view` · `settings.manage` · `audit.read`

No user or role management, no price change, no deleting or voiding an invoice, no closing another
person's shift, no settings, no backups, no exporting the shop.

## الشكل على الشاشة · How the role page shows it

The permission editor reads as nine named groups in this order, each with its Arabic heading, its
English label, the count of permissions in it, and one line under each cell saying what it allows.
The 16 permissions he does not hold are shown greyed under the same groups with the reason, the way
the editor's ceiling already works — not hidden, so the matrix can be defended to a pharmacist who
reads it.
