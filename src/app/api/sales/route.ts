import { netPayments, saleMoneyError } from "@/lib/sale-check";
import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan, can, HttpError, ownRecordsOnly } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { appendPoints, loyaltySettings, pointsEarned, redeemableValue } from "@/lib/loyalty";
import { enqueueInvoice } from "@/lib/integrations";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";
import { INVOICE_NO_RE, takeInvoiceNo } from "@/lib/invoice-no";
import { DIRECT_SALE_ROLES } from "@/lib/permissions";

export const dynamic = "force-dynamic";

/** A big basket is many round trips against a serverless database; give the invocation room to
 *  finish rather than being cut off halfway through a sale. */
export const maxDuration = 60;

/** The methods the till's four buttons and the drawer offer. The database check constraint carries
 *  the same list (migration 035); if one ever changes, both change together. */
const PAYMENT_METHODS = ["cash", "card", "wallet", "credit", "instapay"];

type LineIn = {
  product_id: string;
  batch_id?: string | null;
  name_snapshot?: string;
  qty: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
  tax_amount: number;
};

/** Whether the shop has decided a controlled dispense needs a second hand before it stands. */
async function controlledNeedsApproval(c: any): Promise<boolean> {
  const { rows } = await c.query(`select value from settings where key = 'controlled_requires_approval'`);
  return Boolean(rows[0]?.value?.on);
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "pos.sell");
    const body = await readJson(req);
    const clientId = str(body.client_id, 120);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    if (!clientId) return fail(400, "missing_client_id");
    if (!branchId) return fail(400, "missing_branch");
    assertBranch(user, branchId);

    const existing = await one<{ id: string }>(`select id from sales where client_id = $1`, [clientId]);
    if (existing) return ok({ ok: true, duplicate: true, sale_id: existing.id });

    const lines: LineIn[] = Array.isArray(body.lines) ? body.lines : [];
    if (!lines.length) return fail(400, "empty_sale");
    for (const l of lines) {
      if (!l.product_id || !(num(l.qty) > 0)) return fail(400, "bad_line");
    }

    const payments = Array.isArray(body.payments) && body.payments.length
      ? body.payments
      : [{ method: "cash", amount: num(body.total) }];
    // Every payment method the till offers is accepted here and by the database. A method this
    // server does not know is refused in words the screen can print, never by letting the insert
    // fail inside the transaction: a sale that dies there is a sale lost from the books.
    const unknownMethod = payments.find((p: any) => !PAYMENT_METHODS.includes(String(p.method ?? "")));
    if (unknownMethod) return fail(400, "payment_method_unsupported");
    const moneyError = saleMoneyError(body, lines, payments);
    if (moneyError) return fail(400, moneyError);
    const creditTotal = round2(payments.filter((p: any) => p.method === "credit").reduce((sum: number, p: any) => sum + num(p.amount), 0));
    // Money on the customer's account needs a customer to carry it.
    if (creditTotal > 0 && !str(body.customer_id, 64) && !str(body.customer?.name, 120) && !str(body.customer_phone, 40)) {
      return fail(400, "credit_needs_customer");
    }

    // A prescription on the invoice is a pharmacist's act: a role without the permission cannot
    // attach one, and the refusal happens here rather than by hiding the two fields.
    if ((str(body.prescription_no, 60) || str(body.doctor_name, 120)) && !can(user, "prescriptions.write")) {
      throw new HttpError(403, "prescription_forbidden");
    }
    // A direct sale is the owner's or the admin's own: it needs no drawer open, it is attributed to
    // the person who rang it, and it is marked so reports and shift reconciliation never credit a
    // shift with money it never handled. The permission is checked here, not by hiding a button.
    const direct = body.direct === true;
    // The role is checked as well as the permission: a direct sale is the owner's, the system
    // admin's or a branch manager's, and no other role reaches it even if the permission was
    // granted to it by hand. The screen hides the switch; this refuses the request.
    if (direct && !(can(user, "sales.direct") && DIRECT_SALE_ROLES.includes(user.role))) {
      return fail(403, "direct_sale_forbidden");
    }
    const shiftId = direct ? null : str(body.shift_id, 64);
    const deviceId = str(body.device_id, 64);
    const catalogFetchedAt = str(body.catalog_fetched_at, 40);
    let priceException = false;
    // A receipt always belongs to an open shift; a shift opened while offline is
    // carried on the sale and created here the first time it reaches the server.
    if (!shiftId && !direct) return fail(409, "no_open_shift");

    const saleId = await tx(async (c) => {
      // A customer arrives either as an id or as a name and phone from a device that
      // has never seen the server list; the phone is the identity when it is there.
      let customerId = str(body.customer_id, 64);
      const customerName = str(body.customer?.name, 120) ?? str(body.customer_name, 120);
      const customerPhone = str(body.customer?.phone, 40) ?? str(body.customer_phone, 40);
      if (!customerId && (customerName || customerPhone)) {
        if (customerPhone) {
              const { rows } = await c.query(
            `insert into customers (name, phone) values ($1,$2)
             on conflict (org_id, phone) where phone is not null do update set name = coalesce(nullif(customers.name,''), excluded.name)
             returning id`,
            [customerName ?? customerPhone, customerPhone],
          );
          customerId = rows[0]?.id ?? null;
        } else {
          const { rows } = await c.query(`select id from customers where name = $1 limit 1`, [customerName]);
          if (rows[0]) customerId = rows[0].id;
          else {
            const ins = await c.query(`insert into customers (name) values ($1) returning id`, [customerName]);
            customerId = ins.rows[0].id;
          }
        }
      }
      const { rows: shiftRows } = direct ? { rows: [] as any[] } : await c.query(
        `select id, user_id, status, voided_at from shifts where id = $1`,
        [shiftId],
      );
      if (direct) {
        // no drawer to check: this sale belongs to the person, not to a till session
      } else if (shiftRows.length) {
        // The shift on the receipt has to be this cashier's, still open, and never voided. A closed
        // or someone else's drawer cannot carry a new sale even if its id is presented.
        const sh = shiftRows[0] as { user_id: string; status: string; voided_at: string | null };
        if (sh.user_id !== user.id || sh.status !== "open" || sh.voided_at) {
          throw new HttpError(409, "shift_not_open");
        }
      } else {
        // A shift opened on the device while offline arrives with the first sale. It is created
        // only when this cashier has no other drawer open, so one person never runs two shifts.
        const { rows: openRows } = await c.query(
          `select id from shifts where user_id = $1 and status = 'open' and voided_at is null limit 1`,
          [user.id],
        );
        if (openRows.length) throw new HttpError(409, "shift_not_open");
        await c.query(
          `insert into shifts (id, branch_id, user_id, opening_cash, opened_at)
           values ($1,$2,$3,$4, coalesce($5::timestamptz, now()))
           on conflict (id) do nothing`,
          [shiftId, branchId, user.id, num(body.shift_opening_cash), str(body.shift_opened_at, 40)],
        );
      }
      const id = randomUUID();
      // The number is PH-B1-26122026-001: pharmacy code, branch code, the Cairo day, and this
      // branch's count for that day. The sheet takes its number from invoice_sequences when it
      // opens, so the paper, the list and the sheet agree; if that number is already used (a second
      // till took it, or the sheet was open on another device) this transaction takes the next one
      // and the client is told which number the sale actually carries.
      const asked = str(body.receipt_no, 40);
      const free = asked && INVOICE_NO_RE.test(asked)
        ? (await c.query(`select 1 from sales where receipt_no = $1 limit 1`, [asked])).rowCount === 0
        : false;
      // A number a till brought with it can sit ahead of the day's count. Taking the next one blindly
      // then hit the unique index, and because the count rolls back with the sale, every resend hit
      // it again: a sale stuck for good. So the count moves on until the number is unused.
      let receiptNo = free ? (asked as string) : "";
      for (let tries = 0; !receiptNo && tries < 500; tries++) {
        const { no } = await takeInvoiceNo(c, branchId);
        if (!(await c.query(`select 1 from sales where receipt_no = $1 limit 1`, [no])).rowCount) receiptNo = no;
      }
      await c.query(
        `insert into sales (id, client_id, branch_id, cashier_id, shift_id, subtotal, discount,
                            tax_total, total, paid_total, change_due, currency, created_offline,
                            client_created_at, device_id, catalog_fetched_at, prescription_no, doctor_name, receipt_no,
                            branch_code, direct, direct_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'EGP',$12,$13,$14,$15,$16,$17,$18,
                 (select coalesce(short_code, code) from branches where id = $3), $19, $20)`,
        [
          id, clientId, branchId, user.id, shiftId,
          num(body.subtotal), num(body.discount), num(body.tax_total), num(body.total),
          num(body.paid_total), num(body.change_due), !!body.created_offline,
          str(body.created_at, 40) ?? new Date().toISOString(), deviceId, catalogFetchedAt,
          str(body.prescription_no, 60), str(body.doctor_name, 120), receiptNo,
          direct, direct ? user.id : null,
        ],
      );

      // Loyalty is part of the sale's own transaction: points are earned on net paid (after the
      // discount, without tax), and a redemption is a discount the server validates against the
      // configured cap before it is applied. The idempotency key is the sale id, so a sale synced
      // twice earns once.
      let loyalty: { earned: number; redeemed: number; redeemedValue: number } | null = null;
      if (customerId) {
        const settings = await loyaltySettings();
        const balance = Number((await c.query(`select coalesce(sum(delta),0)::int as n from points_ledger where customer_id = $1`, [customerId])).rows[0]?.n ?? 0);
        const asked = Math.max(0, Math.floor(num(body.redeem_points)));
        const quote = asked > 0 ? redeemableValue(num(body.total), balance, settings) : { points: 0, value: 0 };
        const applied = Math.min(asked, quote.points);
        const value = Number((applied * settings.point_value_egp).toFixed(2));
        if (value > 0) {
          await c.query(`update sales set discount = discount + $2, total = greatest(0, total - $2) where id = $1`, [id, value]);
          await appendPoints(c, { customerId, saleId: id, delta: -applied, reason: "redeem", idempotencyKey: `sale:${id}:redeem`, createdBy: user.id });
        }
        const netPaid = Math.max(0, num(body.total) - num(body.tax_total) - num(body.discount) - value);
        const earned = pointsEarned(netPaid, settings);
        if (earned > 0) await appendPoints(c, { customerId, saleId: id, delta: earned, reason: "earn", idempotencyKey: `sale:${id}:earn`, createdBy: user.id });
        loyalty = { earned, redeemed: applied, redeemedValue: value };
      }

      const subtotalForShare = lines.reduce((sum, l) => sum + num(l.line_total), 0);
      const invoiceDiscount = num(body.discount);

      // A basket of twenty lines used to cost sixty round trips to a serverless database, and the
      // till died on the big baskets. Everything the loop needs - the products, their branch prices,
      // their batches - is read once here. The batches are locked once, in a stable order, so two
      // tills can never both take the last box.
      const productIds = Array.from(new Set(lines.map((l) => l.product_id)));
      const todayCairo = ((await c.query(`select (now() at time zone 'Africa/Cairo')::date::text as d`)).rows[0]?.d ?? "") as string;

      type ProdRow = {
        id: string; name_ar: string; name_en: string | null; controlled: string | null;
        tax_rate: string; price: string | null; updated_at: string | null;
      };
      const prodById = new Map<string, ProdRow>();
      {
        const { rows } = await c.query(
          `select p.id, p.name_ar, p.name_en, p.controlled, p.tax_rate::text as tax_rate,
                  pp.price::text as price, pp.updated_at
             from products p
             left join product_prices pp on pp.product_id = p.id and pp.branch_id = $2
            where p.id = any($1::uuid[])`,
          [productIds, branchId],
        );
        for (const row of rows as ProdRow[]) prodById.set(row.id, row);
      }

      // remaining is what this transaction may still take: two lines of the same product in one
      // basket draw from the same shelf, exactly as the second line's query would have seen it.
      type ShelfRow = {
        id: string; product_id: string; remaining: number; batch_no: string | null;
        expiry: string; received: string; expired: boolean;
      };
      const shelf = new Map<string, ShelfRow[]>();
      const batchById = new Map<string, ShelfRow>();
      {
        const { rows } = await c.query(
          `select id, product_id, qty_on_hand, to_char(expiry_date,'YYYY-MM-DD') as expiry, batch_no,
                  to_char(received_at,'YYYY-MM-DD"T"HH24:MI:SS') as received
             from batches
            where branch_id = $1 and product_id = any($2::uuid[])
            order by product_id, id
              for update`,
          [branchId, productIds],
        );
        const rows2 = rows as { id: string; product_id: string; qty_on_hand: number; expiry: string | null; batch_no: string | null; received: string | null }[];
        for (const r of rows2) {
          const row: ShelfRow = {
            id: r.id, product_id: r.product_id, remaining: Number(r.qty_on_hand), batch_no: r.batch_no,
            // A batch with no expiry never expires, and sorts after every dated box.
            expiry: r.expiry ?? "9999-12-31", received: r.received ?? "",
            expired: !!r.expiry && r.expiry < todayCairo,
          };
          batchById.set(r.id, row);
          const list = shelf.get(r.product_id) ?? [];
          list.push(row);
          shelf.set(r.product_id, list);
        }
        // Nearest expiry first, then the box that arrived first: the same order the per-line query
        // asked the database for, now decided in memory.
        for (const list of shelf.values()) {
          list.sort((a, b) => {
            if (a.expiry !== b.expiry) return a.expiry < b.expiry ? -1 : 1;
            return a.received < b.received ? -1 : 1;
          });
        }
      }

      /** Take qty off a product's shelf, nearest expiry first. A shortfall comes back as a null batch. */
      const fefo = (productId: string, qty: number, excludeBatchId: string | null) => {
        const out: { batch_id: string | null; qty: number }[] = [];
        let left = qty;
        for (const b of shelf.get(productId) ?? []) {
          if (left <= 0) break;
          if (b.expired || b.remaining <= 0) continue;
          if (excludeBatchId && b.id === excludeBatchId) continue;
          const take = Math.min(left, b.remaining);
          b.remaining -= take;
          left -= take;
          out.push({ batch_id: b.id, qty: take });
        }
        if (left > 0) out.push({ batch_id: null, qty: left });
        return out;
      };

      const needsApproval = lines.some((l) => {
        const p = prodById.get(l.product_id);
        return !!p?.controlled && p.controlled !== "none";
      }) ? await controlledNeedsApproval(c) : false;

      const batchDelta = new Map<string, number>();
      const slbRows: { line_id: string; batch_id: string; qty: number }[] = [];
      const movementRows: { product_id: string; batch_id: string | null; qty: number; line_id: string }[] = [];

      for (const l of lines) {
        const prod = prodById.get(l.product_id);
        // A line the server does not know is money with no goods behind it: refuse, never drop it.
        if (!prod) throw new HttpError(409, "product_not_found");
        const serverPrice = prod.price === null ? null : Number(prod.price);
        if (serverPrice !== null && Math.abs(serverPrice - num(l.unit_price)) > 0.005) {
          const changedAt = prod.updated_at ? new Date(prod.updated_at).getTime() : 0;
          const deviceSaw = catalogFetchedAt ? new Date(catalogFetchedAt).getTime() : 0;
          // Only a device whose catalogue predates the price change may charge its own price.
          const stale = !!catalogFetchedAt && changedAt > deviceSaw;
          if (!stale) throw new HttpError(409, "price_mismatch");
          priceException = true;
          await c.query(
            `insert into sync_conflicts (client_id, branch_id, kind, detail) values ($1,$2,'price',$3)`,
            [clientId, branchId, JSON.stringify({ product_id: l.product_id, client_price: num(l.unit_price), server_price: serverPrice })],
          );
        }

        const qty = Math.round(num(l.qty));
        const requestedBatch = str(l.batch_id, 64);
        let allocations: { batch_id: string | null; qty: number }[] = [];
        if (requestedBatch) {
          // Naming the batch is a permission, and the server is where it is decided: a role without
          // it sells on FEFO and cannot steer the box that leaves the counter.
          if (!can(user, "pos.batch")) throw new HttpError(403, "batch_choice_forbidden");
          const batch = batchById.get(requestedBatch);
          if (!batch || batch.product_id !== l.product_id) throw new HttpError(409, "batch_not_found");
          // An expired batch is refused by name, not silently swapped for another one: the cashier
          // has to see that the box in their hand is out of date.
          if (batch.expired) throw new HttpError(409, `batch_expired:${batch.batch_no ?? ""}`);
          const take = Math.min(qty, Math.max(0, batch.remaining));
          batch.remaining -= take;
          // An empty named batch takes nothing: a zero allocation is refused by the database.
          allocations = take > 0 ? [{ batch_id: requestedBatch, qty: take }] : [];
          const rest = qty - take;
          // The named batch is already fully taken; never let the fallback pick it again.
          if (rest > 0) allocations.push(...fefo(l.product_id, rest, requestedBatch));
        } else {
          allocations = fefo(l.product_id, qty, null);
        }

        const shortfall = allocations.filter((a) => a.batch_id === null).reduce((s, a) => s + a.qty, 0);
        // A sale rung up now, against stock the server can see, is refused when the batches cannot
        // cover the line: the cashier learns at the counter, not at closing. A sale that was rung
        // up offline is different — it already happened, so it is recorded and flagged for review
        // rather than rewritten or thrown away.
        if (shortfall > 0 && !body.created_offline) {
          throw new HttpError(409, `insufficient_stock:${shortfall}`);
        }
        if (shortfall > 0) {
          await c.query(
            `insert into sync_conflicts (client_id, branch_id, kind, detail) values ($1,$2,'stock',$3)`,
            [clientId, branchId, JSON.stringify({ product_id: l.product_id, shortfall, reason: "no_batch_stock_on_server" })],
          );
        }

        const firstBatch = allocations.find((a) => a.batch_id)?.batch_id ?? null;
        // A cashier may take a different batch than FEFO would, but the override is recorded with
        // their name against the batch they chose, so the shelf's own rule can be audited later.
        if (requestedBatch && firstBatch && requestedBatch !== firstBatch) {
          await audit({ user, action: "stock.batch_override", entity: "batch", entityId: requestedBatch,
            summary: `product ${l.product_id} · qty ${qty} · over ${firstBatch}`, ip: clientIp(req) });
        }
        const share = subtotalForShare > 0 ? round2((invoiceDiscount * num(l.line_total)) / subtotalForShare) : 0;
        const netTotal = round2(num(l.line_total) + num(l.tax_amount) - share);
        // A controlled or narcotic item is a pharmacist's dispense, not an ordinary line: the role
        // must hold the permission, and with the setting on the dispense waits for a second hand.
        if (prod.controlled && prod.controlled !== "none") {
          if (!can(user, "controlled.dispense")) throw new HttpError(403, `controlled_forbidden:${prod.name_ar}`);
          if (needsApproval) throw new HttpError(409, `controlled_needs_approval:${prod.name_ar}`);
        }
        const { rows: lineRows } = await c.query(
          `insert into sale_lines (sale_id, product_id, batch_id, name_snapshot, qty, unit_price, tax_rate, line_total, tax_amount, discount_share, net_total)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
          [
            id, l.product_id, firstBatch,
            str(l.name_snapshot, 200) ?? prod.name_ar,
            qty, num(l.unit_price), num(l.tax_rate),
            num(l.line_total), num(l.tax_amount), share, netTotal,
          ],
        );
        if (prod.controlled && prod.controlled !== "none") {
          await c.query(
            `insert into controlled_register (branch_id, product_id, batch_id, sale_id, sale_line_id, qty, schedule,
               dispensed_by, patient_name, prescriber, prescription_no)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [branchId, l.product_id, firstBatch, id, lineRows[0].id, qty, prod.controlled,
             user.id, str(body.patient_name, 120), str(body.doctor_name, 120), str(body.prescription_no, 60)],
          );
        }
        const lineId = lineRows[0].id as string;

        for (const a of allocations) {
          if (a.batch_id) batchDelta.set(a.batch_id, (batchDelta.get(a.batch_id) ?? 0) + a.qty);
          // The allocation itself is the record a return reads later: which batch, how many, at
          // what cost. Without it a split line could only be returned to its first batch.
          if (a.batch_id) slbRows.push({ line_id: lineId, batch_id: a.batch_id, qty: a.qty });
          movementRows.push({ product_id: l.product_id, batch_id: a.batch_id, qty: -a.qty, line_id: lineId });
        }
      }

      // The shelf, the allocation records and the stock movements go in three statements for the
      // whole basket instead of three per batch per line.
      if (batchDelta.size) {
        const ids = [...batchDelta.keys()];
        await c.query(
          `update batches set qty_on_hand = qty_on_hand - d.q
             from unnest($1::uuid[], $2::int[]) as d(id, q)
            where batches.id = d.id`,
          [ids, ids.map((batchId) => batchDelta.get(batchId) ?? 0)],
        );
      }
      if (slbRows.length) {
        await c.query(
          `insert into sale_line_batches (sale_line_id, batch_id, quantity, unit_cost)
           select r.line_id, r.batch_id, r.qty, b.cost
             from unnest($1::uuid[], $2::uuid[], $3::int[]) as r(line_id, batch_id, qty)
             join batches b on b.id = r.batch_id
           on conflict (sale_line_id, batch_id) do update set quantity = sale_line_batches.quantity + excluded.quantity`,
          [slbRows.map((r) => r.line_id), slbRows.map((r) => r.batch_id), slbRows.map((r) => r.qty)],
        );
      }
      if (movementRows.length) {
        await c.query(
          `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by, device_id)
           select $1, r.product_id, r.batch_id, r.qty, 'sale', 'sale', r.line_id, $2, $3
             from unnest($4::uuid[], $5::uuid[], $6::int[], $7::text[]) as r(product_id, batch_id, qty, line_id)`,
          [
            branchId, user.id, deviceId,
            movementRows.map((r) => r.product_id), movementRows.map((r) => r.batch_id),
            movementRows.map((r) => r.qty), movementRows.map((r) => r.line_id),
          ],
        );
      }

      // The stored total is the one after any points were redeemed; payments are measured against it.
      const finalTotal = Number((await c.query(`select total::text from sales where id = $1`, [id])).rows[0].total);
      const kept = netPayments(payments, finalTotal);
      const onAccount = round2(kept.filter((p) => p.method === "credit").reduce((sum, p) => sum + p.amount, 0));
      for (const p of kept) {
        // The method was validated against the same list the buttons use before this transaction
        // opened, so it is never coerced here: a payment recorded as "cash" because its method was
        // not understood would be a wrong till, not a failed sale.
        await c.query(`insert into sale_payments (sale_id, method, amount) values ($1,$2,$3)`, [id, p.method, p.amount]);
      }
      if (onAccount > 0 && customerId) {
        await c.query(`update sales set customer_id = $2, on_credit = $3 where id = $1`, [id, customerId, onAccount]);
        await c.query(
          `insert into customer_ledger (customer_id, kind, amount, sale_id, created_by) values ($1,'charge',$2,$3,$4)`,
          [customerId, onAccount, id, user.id],
        );
      } else if (customerId) {
        await c.query(`update sales set customer_id = $2 where id = $1`, [id, customerId]);
      }
      if (priceException) await c.query(`update sales set price_exception = true where id = $1`, [id]);
      // The invoice and the tracking note are queued in the same transaction as the sale, so a
      // document can never be lost. A defect in that queueing must never be able to fail a sale
      // or a receipt, so it is contained here and reported instead of thrown.
      try {
        await enqueueInvoice(c, id);
      } catch (queueErr: any) {
        await c.query(`update sales set notes = coalesce(notes,'') || ' [integration_queue_failed]' where id = $1`, [id]);
        console.error("integration queue failed for sale", id, String(queueErr?.message ?? queueErr));
      }
      return id;
    });

    await audit({
      user, action: direct ? "sale.direct" : "sale.create", entity: "sale", entityId: saleId,
      summary: `total ${round2(num(body.total))} EGP, ${lines.length} line(s)${direct ? ", direct by " + user.name + " without a shift" : ""}${body.created_offline ? ", offline" : ""}`,
      ip: clientIp(req),
    });
    return ok({ ok: true, sale_id: saleId });
  } catch (err) {
    return handleError(err);
  }
}

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "pos.sell");
    const url = new URL(req.url);
    const branchId = url.searchParams.get("branch_id") || user.branch_id;
    if (branchId) assertBranch(user, branchId);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 50) || 50, 500);
    const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);
    const clientId = url.searchParams.get("client_id");
    // The list follows the same rule as the single invoice: a seller reads his own.
    const ownerId = ownRecordsOnly(user) ? user.id : null;
    const rows = await q(
      `select s.id, s.receipt_no, s.total::text, s.status, s.created_at, s.created_offline, s.client_id,
              u.name as cashier, b.name_ar as branch_ar, b.name_en as branch_en,
              (select count(*)::int from sale_lines sl where sl.sale_id = s.id) as line_count
         from sales s
         left join users u on u.id = s.cashier_id
         left join branches b on b.id = s.branch_id and not b.is_test
        where ($1::uuid is null or s.branch_id = $1::uuid)
          and ($4::text is null or s.client_id = $4::text)
          and ($5::uuid is null or s.cashier_id = $5::uuid)
        order by s.created_at desc limit $2 offset $3`,
      [branchId ?? null, limit, offset, clientId, ownerId],
    );
    // The screen shows a page, so the page carries how many there are in all.
    const total = await one<{ n: number }>(
      `select count(*)::int as n from sales s where ($1::uuid is null or s.branch_id = $1::uuid)
          and ($2::uuid is null or s.cashier_id = $2::uuid)`,
      [branchId ?? null, ownerId],
    );
    return ok({ sales: rows, total: total?.n ?? rows.length, limit, offset });
  } catch (err) {
    return handleError(err);
  }
}
