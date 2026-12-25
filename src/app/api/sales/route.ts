import { randomUUID } from "node:crypto";
import { one, q, tx } from "@/lib/db";
import { assertBranch, assertCan, HttpError } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { appendPoints, loyaltySettings, pointsEarned, redeemableValue } from "@/lib/loyalty";
import { enqueueInvoice } from "@/lib/integrations";
import { fail, handleError, num, ok, readJson, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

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

/** Allocate qty across a branch's batches, nearest expiry first. Returns allocations and any shortfall. */
async function fefoAllocate(
  c: any,
  branchId: string,
  productId: string,
  qty: number,
  excludeBatchId: string | null = null,
): Promise<{ batch_id: string | null; qty: number }[]> {
  const { rows } = await c.query(
    `select id, qty_on_hand from batches
      where branch_id = $1 and product_id = $2 and qty_on_hand > 0
        and (expiry_date is null or expiry_date >= (now() at time zone 'Africa/Cairo')::date)
        and ($3::uuid is null or id <> $3::uuid)
      order by expiry_date asc, received_at asc
      for update`,
    [branchId, productId, excludeBatchId],
  );
  const out: { batch_id: string | null; qty: number }[] = [];
  let left = qty;
  for (const row of rows) {
    if (left <= 0) break;
    const take = Math.min(left, Number(row.qty_on_hand));
    if (take > 0) {
      out.push({ batch_id: row.id, qty: take });
      left -= take;
    }
  }
  if (left > 0) out.push({ batch_id: null, qty: left });
  return out;
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "pos.sell");
    const body = await readJson(req);
    const clientId = str(body.client_id, 120);
    const branchId = str(body.branch_id, 64) ?? user.branch_id;
    if (!clientId) return fail(400, "missing_client_id");
    if (!branchId) return fail(400, "missing_branch");
    assertBranch(user, branchId);

    // A till-generated receipt reference must belong to this exact branch installation.
    const askedReceiptNo = str(body.receipt_no, 40);
    if (askedReceiptNo) {
      const match = askedReceiptNo.match(/^([A-Z0-9]{2,8})-(\\d{2,4})-A-(\\d{8})-(\\d{4,6})$/);
      const installationId = str(body.device_installation_id, 36);
      if (!match || !installationId || !/^[0-9a-f-]{36}$/i.test(installationId)) {
        return fail(400, "invalid_receipt_reference");
      }
      const branch = await one<{ code: string }>(`select code from branches where id = $1 and active and not is_test`, [branchId]);
      if (!branch || String(branch.code).toUpperCase() !== match[1]) return fail(409, "receipt_branch_mismatch");
      const registered = await one<{ device_code: string; device_id: string }>(
        `select device_code, device_id from branch_devices where branch_id = $1 and installation_id = $2`,
        [branchId, installationId],
      );
      if (!registered || registered.device_code !== match[2] || registered.device_id !== str(body.device_id, 64)) {
        return fail(409, "receipt_device_not_registered");
      }
    }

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
    const creditTotal = round2(payments.filter((p: any) => p.method === "credit").reduce((sum: number, p: any) => sum + num(p.amount), 0));
    // Money on the customer's account needs a customer to carry it.
    if (creditTotal > 0 && !str(body.customer_id, 64) && !str(body.customer?.name, 120) && !str(body.customer_phone, 40)) {
      return fail(400, "credit_needs_customer");
    }

    const shiftId = str(body.shift_id, 64);
    const deviceId = str(body.device_id, 64);
    const catalogFetchedAt = str(body.catalog_fetched_at, 40);
    let priceException = false;
    // A receipt always belongs to an open shift; a shift opened while offline is
    // carried on the sale and created here the first time it reaches the server.
    if (!shiftId) return fail(409, "no_open_shift");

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
             on conflict (phone) where phone is not null do update set name = coalesce(nullif(customers.name,''), excluded.name)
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
      const { rows: shiftRows } = await c.query(`select id from shifts where id = $1`, [shiftId]);
      if (!shiftRows.length) {
        await c.query(
          `insert into shifts (id, branch_id, user_id, opening_cash, opened_at)
           values ($1,$2,$3,$4, coalesce($5::timestamptz, now()))
           on conflict (id) do nothing`,
          [shiftId, branchId, user.id, num(body.shift_opening_cash), str(body.shift_opened_at, 40)],
        );
      }
      const id = randomUUID();
      // New tills bring the number they reserved before payment. Legacy clients only use
      // the server counter as a compatibility fallback; it never renumbers a supplied reference.
      let receiptNo = askedReceiptNo;
      if (!receiptNo) {
        await c.query(`insert into branch_counters (branch_id) values ($1) on conflict (branch_id) do nothing`, [branchId]);
        const seqRow = (await c.query(
          `update branch_counters set receipt_seq = receipt_seq + 1 where branch_id = $1 returning receipt_seq`,
          [branchId],
        )).rows[0];
        receiptNo = `MOH-${String(seqRow.receipt_seq).padStart(6, "0")}`;
      }
      const refTaken = await c.query(
        `select id from sales where branch_id = $1 and receipt_no = $2 limit 1`,
        [branchId, receiptNo],
      );
      if (refTaken.rows[0]) throw new HttpError(409, "receipt_no_taken");
      await c.query(
        `insert into sales (id, client_id, branch_id, cashier_id, shift_id, subtotal, discount,
                            tax_total, total, paid_total, change_due, currency, created_offline,
                            client_created_at, device_id, catalog_fetched_at, prescription_no, doctor_name, receipt_no)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'EGP',$12,$13,$14,$15,$16,$17,$18)`,
        [
          id, clientId, branchId, user.id, shiftId,
          num(body.subtotal), num(body.discount), num(body.tax_total), num(body.total),
          num(body.paid_total), num(body.change_due), !!body.created_offline,
          str(body.created_at, 40) ?? new Date().toISOString(), deviceId, catalogFetchedAt,
          str(body.prescription_no, 60), str(body.doctor_name, 120), receiptNo,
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

      for (const l of lines) {
        const { rows: prodRows } = await c.query(
          `select p.id, p.name_ar, p.name_en, p.tax_rate::text, pp.price::text as price
             from products p left join product_prices pp on pp.product_id = p.id and pp.branch_id = $2
            where p.id = $1`,
          [l.product_id, branchId],
        );
        const prod = prodRows[0];
        if (!prod) continue;
        const serverPrice = prod.price === null ? null : Number(prod.price);
        if (serverPrice !== null && Math.abs(serverPrice - num(l.unit_price)) > 0.005) {
          const { rows: priceRows } = await c.query(
            `select updated_at from product_prices where product_id = $1 and branch_id = $2`,
            [l.product_id, branchId],
          );
          const changedAt = priceRows[0]?.updated_at ? new Date(priceRows[0].updated_at).getTime() : 0;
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
          const { rows: b } = await c.query(
            `select id, qty_on_hand, expiry_date from batches where id = $1 and branch_id = $2 and product_id = $3`,
            [requestedBatch, branchId, l.product_id],
          );
          const batch = b[0];
          // A batch with no expiry never expires: only a date in the past does.
          const expired = batch ? (batch.expiry_date ? new Date(batch.expiry_date) < new Date(new Date().toISOString().slice(0, 10)) : false) : true;
          if (!batch || expired) {
            allocations = await fefoAllocate(c, branchId, l.product_id, qty);
          } else {
            const take = Math.min(qty, Math.max(0, Number(batch.qty_on_hand)));
            allocations = [{ batch_id: requestedBatch, qty: take }];
            const rest = qty - take;
            // The named batch is already fully taken; never let the fallback pick it again.
            if (rest > 0) allocations.push(...(await fefoAllocate(c, branchId, l.product_id, rest, requestedBatch)));
          }
        } else {
          allocations = await fefoAllocate(c, branchId, l.product_id, qty);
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
        const lineId = lineRows[0].id as string;

        for (const a of allocations) {
          if (a.batch_id) {
            await c.query(`update batches set qty_on_hand = qty_on_hand - $2 where id = $1`, [a.batch_id, a.qty]);
          }
          // The allocation itself is the record a return reads later: which batch, how many, at
          // what cost. Without it a split line could only be returned to its first batch.
          await c.query(
            `insert into sale_line_batches (sale_line_id, batch_id, quantity, unit_cost)
             select $1, $2, $3, cost from batches where id = $2
             on conflict (sale_line_id, batch_id) do update set quantity = sale_line_batches.quantity + excluded.quantity`,
            [lineId, a.batch_id, a.qty],
          );
          await c.query(
            `insert into stock_movements (branch_id, product_id, batch_id, qty, kind, ref_type, ref_id, created_by, device_id)
             values ($1,$2,$3,$4,'sale','sale',$5,$6,$7)`,
            [branchId, l.product_id, a.batch_id, -a.qty, lineId, user.id, deviceId],
          );
        }
      }

      for (const p of payments) {
        const method = ["cash", "card", "wallet", "credit", "instapay"].includes(p.method) ? p.method : "cash";
        await c.query(`insert into sale_payments (sale_id, method, amount) values ($1,$2,$3)`, [id, method, num(p.amount)]);
      }
      if (creditTotal > 0 && customerId) {
        await c.query(`update sales set customer_id = $2, on_credit = $3 where id = $1`, [id, customerId, creditTotal]);
        await c.query(
          `insert into customer_ledger (customer_id, kind, amount, sale_id, created_by) values ($1,'charge',$2,$3,$4)`,
          [customerId, creditTotal, id, user.id],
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
      user, action: "sale.create", entity: "sale", entityId: saleId,
      summary: `total ${round2(num(body.total))} EGP, ${lines.length} line(s)${body.created_offline ? ", offline" : ""}`,
      ip: clientIp(req),
    });
    return ok({ ok: true, sale_id: saleId });
  } catch (err: any) {
    if (err?.code === "23505" && err?.constraint === "sales_receipt_no_branch_idx") {
      return fail(409, "receipt_no_taken");
    }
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
    const rows = await q(
      `select s.id, s.receipt_no, s.total::text, s.status, s.created_at, s.created_offline, s.client_id,
              u.name as cashier, b.name_ar as branch_ar, b.name_en as branch_en,
              (select count(*)::int from sale_lines sl where sl.sale_id = s.id) as line_count
         from sales s
         left join users u on u.id = s.cashier_id
         left join branches b on b.id = s.branch_id and not b.is_test
        where ($1::uuid is null or s.branch_id = $1::uuid)
          and ($4::text is null or s.client_id = $4::text)
        order by s.created_at desc limit $2 offset $3`,
      [branchId ?? null, limit, offset, clientId],
    );
    // The screen shows a page, so the page carries how many there are in all.
    const total = await one<{ n: number }>(
      `select count(*)::int as n from sales s where ($1::uuid is null or s.branch_id = $1::uuid)`,
      [branchId ?? null],
    );
    return ok({ sales: rows, total: total?.n ?? rows.length, limit, offset });
  } catch (err) {
    return handleError(err);
  }
}
