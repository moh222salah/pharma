import { one, q } from "@/lib/db";
import { assertCan } from "@/lib/rbac";
import { audit, clientIp } from "@/lib/audit";
import { fail, handleError, num, ok, readJson, requireEditor, requireUser, str } from "@/lib/api";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

/** Customers with what each one owes, and the ledger behind the number. */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    assertCan(user, "pos.sell");
    const url = new URL(req.url);
    const id = str(url.searchParams.get("id"), 64);
    if (id) {
      const ledger = await q(
        `select l.id, l.kind, l.amount::text, l.note, l.created_at, l.sale_id,
                (select count(*)::int from sales s where s.id = l.sale_id) as has_sale
           from customer_ledger l where l.customer_id = $1 order by l.created_at desc limit 200`,
        [id],
      );
      return ok({ ledger });
    }
    const customers = await q(
      `select c.id, c.name, c.phone, c.active, c.created_at,
              coalesce((select sum(case when l.kind = 'charge' then l.amount else -l.amount end)
                          from customer_ledger l where l.customer_id = c.id), 0)::text as balance,
              (select count(*)::int from sales s where s.customer_id = c.id) as invoices
         from customers c order by c.name limit 500`,
    );
    return ok({ customers });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireEditor();
    assertCan(user, "pos.sell");
    const body = await readJson(req);
    const action = str(body.action, 20) ?? "create";

    if (action === "payment") {
      const customerId = str(body.customer_id, 64);
      const amount = round2(num(body.amount));
      if (!customerId || !(amount > 0)) return fail(400, "missing_fields");
      const customer = await one<{ id: string }>(`select id from customers where id = $1`, [customerId]);
      if (!customer) return fail(404, "customer_not_found");
      await q(
        `insert into customer_ledger (customer_id, kind, amount, note, created_by) values ($1,'payment',$2,$3,$4)`,
        [customerId, amount, str(body.note, 200), user.id],
      );
      await audit({ user, action: "customer.payment", entity: "customer", entityId: customerId, summary: `${amount} EGP`, ip: clientIp(req) });
      return ok({ ok: true });
    }

    const name = str(body.name, 120);
    const phone = str(body.phone, 40);
    if (!name) return fail(400, "missing_fields");
    // A phone is the customer's identity at the counter: it is normalised once, and a second
    // attempt with the same number returns the customer already on file instead of a twin.
    const phoneNorm = (phone ?? "").replace(/[^0-9+]/g, "") || null;
    const existing = phoneNorm
      ? await one<{ id: string; name: string }>(
          `select id, name from customers where phone_norm = $1 and merged_into is null limit 1`, [phoneNorm])
      : null;
    if (existing) return ok({ ok: true, customer_id: existing.id, customer: existing, duplicate: true });
    const created = await one<{ id: string }>(
      `insert into customers (name, phone, phone_norm, organization, alt_phone, gender, birthdate, email, governorate, address, tags, created_by)
       values ($1,$2,$3,'default',$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [name, phone, phoneNorm, str(body.alt_phone, 40), str(body.gender, 12), str(body.birthdate, 10),
       str(body.email, 120), str(body.governorate, 80), str(body.address, 240),
       Array.isArray(body.tags) ? body.tags.map((t: unknown) => String(t).slice(0, 30)) : [], user.id],
    );
    await audit({ user, action: "customer.create", entity: "customer", entityId: created!.id, summary: name, ip: clientIp(req) });
    return ok({ ok: true, customer_id: created!.id, customer: { id: created!.id, name } });
  } catch (err) {
    return handleError(err);
  }
}
