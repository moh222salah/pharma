# Permissions matrix

Every screen in the app, every action that screen really takes, and which role may take it - and,
for the roles that are scoped, how far their reach goes. This is the document he approves before it is
wired into the server. Nothing here is a switch that does nothing: each cell is an action the code
really performs.

## Roles

| Role | Arabic | Scope |
|---|---|---|
| owner | مالك | every branch, every action, every record |
| admin | مدير النظام | every branch, every action except deleting the owner's account |
| manager | مدير فرع | his own branch only: its sales, its stock, its staff. He adds and edits his branch's staff and hands out roles that do not outrank his own. Never another branch, never a role definition, never the shop-wide settings |
| cashier | كاشير | his own invoices and his own operations, on his own branch. No stock figures, no expiry, no staff, no settings |
| pharmacist | صيدلي | selling and his own sales only. No stock figures, no expiry lists, no money screens, no settings |
| storekeeper | أمين مخزن | stock, batches, transfers, purchases, labels. No selling, no money |
| accountant | محاسب | money and reporting: sales, returns, purchases, reports, audit. No selling, no stock edits |

`admin`, `pharmacist`, `storekeeper` and `accountant` do not exist as roles today; they are proposed here so a new role is defined in this table rather than coded per screen.

## Matrix

`—` means no access at all. A scope in brackets limits the row even when the action is allowed.

| Screen | owner | admin | manager | cashier | pharmacist | storekeeper | accountant |
|---|---|---|---|---|---|---|---|
| الرئيسية (Home) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | view (own figures, no stock cards) | view (own figures, no stock cards) | view (stock figures only) | view |
| الكاشير (Cashier) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,sell (his branch) | view,sell (own branch) | view,sell | — | — |
| المبيعات (Sales) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,export (his branch) | view (own invoices only) | view (own invoices only) | — | view,export (all branches he is given) |
| المرتجعات (Returns) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create (his branch) | view,create (own sales only) | view,create (own sales only) | — | view |
| الورديات (Shifts) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch staff) | view,create,edit (own shift only) | view,create,edit (own shift) | — | view (cash closings) |
| العملاء (Customers) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch) | view,create,edit | view,create,edit | — | view,create,edit |
| الأصناف (Products) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (read-only) | view (read-only, no prices edit) | view | view,create,edit | view |
| المخزون (Stock) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch) | — | — | view,create,edit | view |
| التوفر (Availability) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | — | view | view |
| حركات المخزون (Stock movements) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | — | view | view |
| قريب الانتهاء (Expiry) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | — | view | — |
| التحويلات (Transfers) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create (his branch) | — | — | view,create,edit | view |
| المشتريات (Purchases) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch) | — | — | view,create,edit | view,create,edit |
| الملصقات (Labels) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,print (his branch) | view,print | view,print | view,print | — |
| التقارير (Reports) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch only) | — | — | view (stock reports) | view,export |
| الربط (Integrations) | view,create,edit,delete,approve | view,create,edit,delete,approve | — | — | — | — | — |
| الطباعة (Printing) | view,create,edit,delete,approve | view,create,edit,delete,approve | view | — | — | — | — |
| المستخدمون والصلاحيات (Users and roles) | view,create,edit,delete,approve | view,create,edit | view,create,edit (his branch staff only, never another branch, never an account above him, never a permission he does not hold, never a role definition) | — | — | — | — |
| سجل الحركات (Audit log) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | — | — | view |

## The rules behind the table

1. A refusal is server-side. Every route, server action and API endpoint checks the permission and the scope itself; hiding a button is presentation, never the control.
2. `own records` means the row belongs to that user: a cashier reading another cashier's invoice by typing its URL is refused, not shown a page.
3. `his branch` means the row's branch is the user's branch. A branch manager acting on another branch's stock, sales, staff or roles is refused.
4. Owner-only: settings that change money or identity for the whole shop (tax, pharmacy code, invoice settings), deleting users, and exporting every branch.
5. A role added later is a row in this table plus a row in `roles`; no screen gets a hard-coded role name.

## His two answers, and what they changed

On 26 December he settled the two open questions in his own words:

- «المدير للفرع له صلاحيات فرعه طبعا» — a branch manager has his own branch's powers. The matrix now
  gives him his branch's staff: he adds and edits people on his branch, assigns a role that does not
  outrank his own, and can grant only permissions he holds himself. He still cannot define a role,
  touch another branch, or open the shop-wide integrations screen.
- «و ارقام المخزون لمدير الفرع والمالك فقط» — stock figures and expiry belong to the branch manager
  and the owner. The cashier loses every stock figure and the expiry list; the pharmacist loses them
  too and keeps selling and his own sales.

## What the server refuses, and how it was proved

`scripts/qa/permissions-refusals.mjs` runs each of these against a real server with a real session
per role and prints the status and the server's own reason. All of them hold:

| Refusal | Request | Answer |
|---|---|---|
| A cashier reads his own invoice | `GET /api/sales/<his sale>` | 200 |
| A cashier reads the invoice rung at the next till | `GET /api/sales/<another cashier's sale>` | 403 `own_records_only` |
| A branch manager reaches another branch's stock | `GET /api/stock?branch_id=<other branch>` | 403 `branch_forbidden` |
| A branch manager adds staff to another branch | `POST /api/users` with another branch | 403 `branch_forbidden` |
| A branch manager edits an account above him | `PATCH /api/users` on the owner | 403 `branch_forbidden` |
| A cashier reaches staff, roles, integrations or the audit log | `GET /api/users`, `/api/roles`, `/api/integrations`, `/api/export/audit` | 403 `forbidden` |
| The owner reaches all of it | the same four | 200 |
| A cashier asks for a stock figure | `GET /api/stock`, `GET /api/availability` | 403 `forbidden` |
| A cashier opens the shelf or the expiry list | `/ar/stock`, `/ar/stock/expiry` | redirected to the home screen |
| A cashier reads the catalogue | `GET /api/products` | 200, 634 products, `stock_branch` and `stock_total` both `null` |

Two things this deliberately does not do, and why:

1. **The till still receives the shelf it sells from.** A sale cannot be rung without knowing what is
   on the shelf, so the till's own catalogue carries it. What the till does *not* do for a role
   without `stock.view` is print a quantity or a day count: the batch picker names the batch and says
   it is sellable. Every screen that reports stock as information is refused, as the table above shows.
2. **The bell counts nothing it may not show.** The low-stock, out-of-stock and expiring counts are
   only computed for a role that holds the matching permission, so a cashier's bell carries no stock
   number at all.
