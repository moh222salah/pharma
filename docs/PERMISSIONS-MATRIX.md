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
| manager | مدير فرع | his own branch only: its sales, stock, staff, roles of that branch. Never another branch |
| cashier | كاشير | his own invoices and operations only, on his own branch |
| pharmacist | صيدلي | selling and reading, his own invoices, no money screens, no settings |
| storekeeper | أمين مخزن | stock, batches, transfers, purchases, labels. No selling, no money |
| accountant | محاسب | money and reporting: sales, returns, purchases, reports, audit. No selling, no stock edits |

`admin`, `pharmacist`, `storekeeper` and `accountant` do not exist as roles today; they are proposed here so a new role is defined in this table rather than coded per screen.

## Matrix

`—` means no access at all. A scope in brackets limits the row even when the action is allowed.

| Screen | owner | admin | manager | cashier | pharmacist | storekeeper | accountant |
|---|---|---|---|---|---|---|---|
| الرئيسية (Home) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | view (own figures) | view (own figures) | view (stock figures only) | view |
| الكاشير (Cashier) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,sell (his branch) | view,sell (own branch) | view,sell | — | — |
| المبيعات (Sales) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,export (his branch) | view (own invoices only) | view (own invoices only) | — | view,export (all branches he is given) |
| المرتجعات (Returns) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create (his branch) | view,create (own sales only) | view,create (own sales only) | — | view |
| الورديات (Shifts) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch staff) | view,create,edit (own shift only) | view,create,edit (own shift) | — | view (cash closings) |
| العملاء (Customers) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch) | view,create,edit | view,create,edit | — | view,create,edit |
| الأصناف (Products) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (read-only) | view (read-only, no prices edit) | view | view,create,edit | view |
| المخزون (Stock) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch) | — | view | view,create,edit | view |
| التوفر (Availability) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | view | view | view | view |
| حركات المخزون (Stock movements) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | view | view | view |
| قريب الانتهاء (Expiry) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | view | view | — |
| التحويلات (Transfers) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create (his branch) | — | — | view,create,edit | view |
| المشتريات (Purchases) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,create,edit (his branch) | — | — | view,create,edit | view,create,edit |
| الملصقات (Labels) | view,create,edit,delete,approve | view,create,edit,delete,approve | view,print (his branch) | view,print | view,print | view,print | — |
| التقارير (Reports) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch only) | — | — | view (stock reports) | view,export |
| الربط (Integrations) | view,create,edit,delete,approve | view,create,edit,delete,approve | — | — | — | — | — |
| الطباعة (Printing) | view,create,edit,delete,approve | view,create,edit,delete,approve | view | — | — | — | — |
| المستخدمون والصلاحيات (Users and roles) | view,create,edit,delete,approve | view,create,edit | view,create,edit (his branch staff only, never another branch) | — | — | — | — |
| سجل الحركات (Audit log) | view,create,edit,delete,approve | view,create,edit,delete,approve | view (his branch) | — | — | — | view |

## The rules behind the table

1. A refusal is server-side. Every route, server action and API endpoint checks the permission and the scope itself; hiding a button is presentation, never the control.
2. `own records` means the row belongs to that user: a cashier reading another cashier's invoice by typing its URL is refused, not shown a page.
3. `his branch` means the row's branch is the user's branch. A branch manager acting on another branch's stock, sales, staff or roles is refused.
4. Owner-only: settings that change money or identity for the whole shop (tax, pharmacy code, invoice settings), deleting users, and exporting every branch.
5. A role added later is a row in this table plus a row in `roles`; no screen gets a hard-coded role name.

