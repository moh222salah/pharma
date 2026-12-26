<div align="center">

<img src="docs/assets/hero.svg" alt="Pharma — pharmacy point of sale and stock, Arabic first, keeps selling with no connection" width="100%">

# PHARMA

**A bilingual pharmacy operating platform: point of sale, stock, batches and expiry across branches, built to keep selling when the connection does not.**

[![Live application](https://img.shields.io/badge/LIVE-OPEN%20PHARMA-0A2342?style=for-the-badge&logo=vercel&logoColor=white)](https://pharma-phi-three.vercel.app/)
[![Source](https://img.shields.io/badge/SOURCE-GITHUB-111827?style=for-the-badge&logo=github)](https://github.com/moh222salah/pharma)
![Arabic first](https://img.shields.io/badge/ARABIC-FIRST%20RTL-164E8F?style=for-the-badge)
![Currency](https://img.shields.io/badge/CURRENCY-EGP-D4AF37?style=for-the-badge)

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white)

</div>

---

## Contents

| | | |
| --- | --- | --- |
| [What it is](#what-it-is) | [Screens](#screens) | [How it works](#how-it-works) |
| [Under the hood](#under-the-hood) | [Access and audit](#access-and-audit) | [Run it locally](#run-it-locally) |
| [Quality](#quality) | [Status and boundaries](#status-and-boundaries) | [Documentation](#documentation) |

---

## What it is

PHARMA runs a pharmacy counter and the stock behind it in one workspace: a cashier sells from a shelf that shows what is actually on it, at the price that branch charges, from the batch that expires first; a manager receives deliveries, moves stock between branches, opens and closes shifts, and reads what the day did.

It is Arabic first. Every screen is designed in Arabic and English at the same quality, right to left as the default, with Latin digits and isolated currency so an amount never reorders inside an Arabic sentence.

<details>
<summary><b>The three principles behind it</b></summary>

- **Keep the counter moving.** A sale is written to the device before it is written to the server. If the connection drops mid-transaction the receipt still prints, the stock still moves on the screen, and the sale syncs when the line returns.
- **Make every movement traceable.** A quantity is not a number on a product: it belongs to a batch, in a branch, with an expiry date, and every change to it leaves a record.
- **Give people exactly the access they need.** Permissions are checked on the server for every route and every action, a cashier sees his own day, and the audit log records who changed what.

</details>

<details>
<summary><b>What is inside the box</b></summary>

- Point of sale with search by name, barcode or code, a cart with batch choice, cash, card, wallet, credit, split payment, hold and recall, and a printed 80 mm receipt with a real Code128 of the receipt number.
- Multi-branch stock: per-branch prices, per-branch quantity, batch numbers and expiry dates, nearest-expiry-first allocation, and a near-expiry list.
- Purchasing and transfers: supplier orders received line by line, dispatch and receipt recorded separately, discrepancies kept rather than overwritten.
- Shifts and cash: open with a float, sell, take expenses, close with counted cash and a variance.
- Returns that restock the original batch, reprints that require a reason, and a void that is recorded rather than erased.
- Customers with credit balances, prescriptions, controlled-item register, labels, loyalty points.
- Reports split by what they cost to read: a money report and a stock report, each behind its own permission.
- An audit log, a permission matrix per role, and an owner who can grant or deny any single permission to any person.

</details>

---

## Screens

Every image below is a current screen from the running application, captured from the deployed build. Nothing here is a mockup, and no figure in them is invented.

<div align="center">
  <img src="docs/screens/today-ar-1440.png" alt="اليوم — the day at a glance" width="880">
  <br>
  <sub><b>اليوم</b> — the day's takings, cash, card, wallet and credit, sales by hour, and the latest invoices with their own serials.</sub>
</div>

<br>

<div align="center">
  <img src="docs/screens/pos-ar-1440.png" alt="الكاشير — the till" width="880">
  <br>
  <sub><b>الكاشير</b> — the shelf with its own counter, search by name or barcode, category and sort on the rail, and the cart that follows the cashier.</sub>
</div>

<br>

<div align="center">
  <img src="docs/screens/settings-ar-1440.png" alt="إعدادات المتجر — the shop's own switches" width="880">
  <br>
  <sub><b>إعدادات المتجر</b> — what a receipt prints, the branch lines that ride on it, and the screen a cashier opens on. The preview is the receipt as the till prints it.</sub>
</div>

<br>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screens/pos-ar-390.png" alt="The till on a phone" width="250"><br>
      <sub>The till on a phone: the hero runs edge to edge, the branch sits at its edge, and the search keeps half the row.</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screens/stock-ar-1440.png" alt="المخزون per branch" width="250"><br>
      <sub><b>المخزون</b> — quantity per branch, with what is sellable and what has expired kept apart.</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screens/pos-en-1440.png" alt="The till in English, dark theme" width="250"><br>
      <sub>The same till in English, in the dark theme. One design, two languages, two themes.</sub>
    </td>
  </tr>
</table>

---

## How it works

<details>
<summary><b>1 · Offline-first checkout</b></summary>

The till loads a branch-aware snapshot of products, prices, stock, tax and the cashier's shift, and keeps it in IndexedDB. A completed sale is written to a local outbox before any network request is attempted, so a lost connection cannot lose a sale that a customer has already paid for.

Each sale carries a client identifier. The server is idempotent on that identifier, so a retry after a dropped response never creates a second invoice. When the line returns, queued sales drain in order; a stock difference discovered during the drain is recorded as a conflict for a person to settle rather than silently overwriting a shelf.

The service worker caches the application shell and the cashier's resources after the first successful load. Offline support is a promise about selling, not a claim that every management screen works without a network.

</details>

<details>
<summary><b>2 · Batches, expiry and the shelf</b></summary>

Stock is kept per branch and per batch. Receiving captures a batch number and an expiry date; a sale allocates nearest-expiry-first, and refuses a batch that has already expired at the server, not only on the screen. A return puts the quantity back into the batch it came from.

The shelf tells the truth about itself: a product with no price says it needs one instead of showing zero, an item with no stock says it has none instead of hiding, and an expired batch is separated from a sellable one rather than counted with it.

</details>

<details>
<summary><b>3 · Purchasing and branch transfers</b></summary>

A purchase order is received against its lines, and each received line creates a batch and a stock movement. Transfers record dispatch and destination receipt independently: what left, what arrived, and the difference between them, which stays visible.

</details>

<details>
<summary><b>4 · Receipts and printing</b></summary>

A receipt is a document: the shop's name, the branch, the number with a real Code128, the items Arabic first with the Latin name beneath, the total as the largest figure, and how the money arrived. It prints to an 80 mm thermal printer through ESC/POS raster data where a printer is available, to the browser otherwise, and every job is queued so a device with no printer loses nothing.

The same values feed the receipt card at the till, the thermal raster, the browser print and the receipt page a manager opens later, and they travel with the offline catalogue, so a disconnected device prints the same document as an online one.

</details>

<details>
<summary><b>5 · The shop's own settings</b></summary>

One screen carries the decisions that belong to the shop rather than to the software: the receipt header and footer in both languages, whether the branch address and phone ride on the receipt, and whether a cashier opens on his own day or straight on the till.

A phone number prints only if it could be dialled. A short or placeholder number leaves the line off rather than printing four digits under the shop's name.

</details>

---

## Under the hood

<details>
<summary><b>Stack and shape</b></summary>

Next.js App Router with React Server Components, TypeScript, and PostgreSQL over a pooled connection. Server components read the database directly; client components are used only where a person is interacting. The permission check happens in the server layer of every route and every page, so hiding a link is never the only control.

The interface is built from design tokens: one accent per meaning (blue for the system and selling, teal for stock, violet for money and people), light and dark as one switch, and a spacing and radius scale that keeps a phone and a desk the same product.

</details>

<details>
<summary><b>Data model</b></summary>

Products carry a name in Arabic and English, a form, a unit, a tax rate, a minimum stock and an optional market price. Prices are per branch. Batches carry a batch number, an expiry date and a quantity, per branch. Sales carry their lines, their payments, their batches and their branch. Stock movements record every quantity change with its reason. Customers carry a ledger of charges and payments. Roles carry a permission set, and a person can be granted or denied a single permission on top of their role.

Money is stored as numeric and rendered through one formatter, so an amount reads the same in a receipt, a report and a list.

</details>

<details>
<summary><b>Sync and conflicts</b></summary>

Queued operations drain in the order they were made. Each carries the client identifier that makes it idempotent. When the server's stock disagrees with what the device sold, the sale is accepted and the difference becomes a conflict row with both figures, so a person decides rather than a rule guessing.

</details>

<details>
<summary><b>Time and money</b></summary>

Every day boundary, every group by day and every "today" comparison reads the Cairo calendar day, so a sale at one in the morning belongs to the day the shop calls today. Amounts are Latin digits, isolated for right-to-left text, with a non-breaking space before the currency.

</details>

---

## Access and audit

| Role | What it is for |
| --- | --- |
| Owner | The whole organisation: every branch, every screen, every permission, and the ability to grant or deny one permission to one person. |
| Branch manager | Management inside the assigned branch, limited by the same permission matrix. |
| Cashier | The counter: selling, his own shift, his own day. |
| Pharmacist | The counter plus prescriptions and the controlled register. |
| Storekeeper | Stock: receiving, transfers, opening stock and the stock report, without the money. |

<details>
<summary><b>How access is enforced</b></summary>

- Scrypt password hashing with a random salt per user, and server-side sessions stored as hashes behind an HTTP-only cookie.
- A permission check on every API route and every page, with branch scope applied to the query itself rather than to the menu.
- A cashier's own figures only, enforced in the query, not in the view.
- Audit rows for sign-in, sales, voids, reprints, permission changes, settings changes and role edits.
- Login throttling per address, parameterised SQL everywhere, and security headers on every response.

See [SECURITY.md](SECURITY.md) for the controls and the known gaps, which include no two-factor authentication, no dedicated CSRF token, rate limiting per instance rather than globally, and an audit log that the database does not make immutable.

</details>

---

## Run it locally

<details>
<summary><b>Prerequisites and steps</b></summary>

- Node.js compatible with the project toolchain.
- A PostgreSQL database.
- Environment variables for the database connection and the session secret.

```bash
npm install
npm run db:migrate     # apply the schema
npm run db:seed        # seed the first owner and the base catalogue
npm run dev            # http://localhost:3000
```

For a production check, `npm run build` then `npm start`. Note that the production security policy does not allow `eval`, so the development server is the only place a dev-only bundler feature is available; every interactive check belongs on a production build.

</details>

---

## Quality

<details>
<summary><b>What is checked, and how</b></summary>

- End-to-end specifications with Playwright for the critical flows, including the offline sale path.
- A bilingual scan over the interface, so a screen that is missing a translation is caught rather than discovered.
- Domain tests for nearest-expiry allocation and for loyalty arithmetic.
- Every screen is measured at phone, tablet and desktop widths in both themes: horizontal overflow, tap targets under 44 pixels, and console errors are treated as defects, not as polish.

</details>

---

## Status and boundaries

| Capability | Status |
| --- | --- |
| Point of sale with an offline queue | Implemented; the offline sale path has an end-to-end specification. |
| Idempotent sale synchronisation | Implemented on a unique client identifier. |
| Batches and expiry in receiving and sale allocation | Implemented, with server-side refusal of an expired batch. |
| Returns and refunds | Implemented, restocking the original batch. |
| Branch transfers | Implemented, with dispatch and receipt recorded separately. |
| Supplier purchase orders | Implemented, with receiving against ordered lines. |
| ESC/POS receipt jobs | Implemented; delivery depends on WebUSB or a local bridge. |
| Shop settings | Implemented; the receipt contact switches default off and are the owner's to turn on. |
| Complete offline coverage of management screens | Partial by design: selling is offline-first, administration expects a connection. |
| Dedicated barcode hardware | Keyboard-wedge scanners work through the search field; a driver-level integration is not built. |
| Direct printing without a bridge | Not built. |
| Unit tests | Not yet established; the coverage that exists is end-to-end and domain-level. |

---

## Documentation

| Document | What it holds |
| --- | --- |
| [Architecture](ARCHITECTURE.md) | Structure, offline model, data model and operational flows. |
| [Security](SECURITY.md) | Authentication, authorisation, controls and known gaps. |
| [Decisions](DECISIONS.md) | Every technical decision with the reason it was made. |
| [Content needs](CONTENT_NEEDS.md) | The business content and configuration that only the owner can supply. |
| [Changelog](CHANGELOG.md) | Implementation notes in the order they happened. |
| [Permissions matrix](docs/PERMISSIONS-MATRIX.md) | Every permission against every role. |

---

<div align="center">
  <sub>Built for Egyptian pharmacy counters: Arabic first, priced in Egyptian pounds, and usable on the day the internet is not.</sub>
</div>


### Public catalogue import preflight

Run `npm run catalogue:dry-run` to validate the checked-in public catalogue snapshots and report the candidate/observation counts without connecting to PostgreSQL or writing data. The actual import remains a separately guarded operation requiring `DATABASE_URL` and the manual GitHub Actions workflow.
