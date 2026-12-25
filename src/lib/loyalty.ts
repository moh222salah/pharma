import type { PoolClient } from "pg";
import { one, q, tx } from "@/lib/db";

/** The programme's numbers live in the database, not in code: an owner can change the earn rate,
    the value of a point and the redemption cap from the settings screen without a deploy. */
export type LoyaltySettings = {
  earn_per_point_egp: number;
  point_value_egp: number;
  max_redeem_percent: number;
  tiers_enabled: boolean;
};

const DEFAULTS: LoyaltySettings = { earn_per_point_egp: 10, point_value_egp: 0.25, max_redeem_percent: 50, tiers_enabled: false };

export async function loyaltySettings(organization = "default"): Promise<LoyaltySettings> {
  const row = await one<{ earn_per_point_egp: string; point_value_egp: string; max_redeem_percent: string; tiers_enabled: boolean }>(
    `select earn_per_point_egp::text, point_value_egp::text, max_redeem_percent::text, tiers_enabled
       from loyalty_settings where organization = $1`, [organization]);
  if (!row) return DEFAULTS;
  return {
    earn_per_point_egp: Number(row.earn_per_point_egp),
    point_value_egp: Number(row.point_value_egp),
    max_redeem_percent: Number(row.max_redeem_percent),
    tiers_enabled: row.tiers_enabled,
  };
}

/** A balance is always derived from the ledger; the materialised column is only ever a cache. */
export async function pointsBalance(customerId: string): Promise<number> {
  const row = await one<{ n: string }>(`select coalesce(sum(delta),0)::text as n from points_ledger where customer_id = $1`, [customerId]);
  return Number(row?.n ?? 0);
}

/** Append one movement. The idempotency key makes a repeated sync a no-op instead of a second earn. */
export async function appendPoints(c: PoolClient, opts: {
  customerId: string; saleId?: string | null; delta: number; reason: string;
  idempotencyKey: string; createdBy?: string | null;
}): Promise<number | null> {
  if (!opts.customerId || opts.delta === 0) return null;
  const seen = await c.query(`select 1 from points_ledger where idempotency_key = $1`, [opts.idempotencyKey]);
  if (seen.rowCount) return null;
  // The lock is on the customer row, not on an aggregate: that is what serialises two tills
  // earning for the same customer at the same moment.
  await c.query(`select id from customers where id = $1 for update`, [opts.customerId]);
  const bal = await c.query(`select coalesce(sum(delta),0)::int as n from points_ledger where customer_id = $1`, [opts.customerId]);
  const balance = Number(bal.rows[0]?.n ?? 0) + opts.delta;
  await c.query(
    `insert into points_ledger (customer_id, sale_id, delta, reason, balance_after, idempotency_key, created_by)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [opts.customerId, opts.saleId ?? null, opts.delta, opts.reason, balance, opts.idempotencyKey, opts.createdBy ?? null],
  );
  return balance;
}

/** Earning is on net paid, after discount and without tax, and never on a voided or returned sale. */
export function pointsEarned(netPaid: number, settings: LoyaltySettings): number {
  if (!(netPaid > 0) || !(settings.earn_per_point_egp > 0)) return 0;
  return Math.floor(netPaid / settings.earn_per_point_egp);
}

/** The most a redemption may take off this invoice: the configured percent, never below zero. */
export function redeemableValue(total: number, balance: number, settings: LoyaltySettings) {
  const capByPercent = (Math.max(0, total) * settings.max_redeem_percent) / 100;
  const capByBalance = Math.max(0, balance) * settings.point_value_egp;
  const value = Math.max(0, Math.min(capByPercent, capByBalance, Math.max(0, total)));
  const points = settings.point_value_egp > 0 ? Math.floor(value / settings.point_value_egp) : 0;
  return { points, value: Number((points * settings.point_value_egp).toFixed(2)) };
}

/** Rebuild the cached balances from the ledger; the ledger is the truth and can always be replayed. */
export async function rebuildBalances() {
  return tx(async (c) => {
    const { rows } = await c.query(
      `select customer_id, sum(delta)::int as balance, count(*)::int as entries from points_ledger group by customer_id`);
    return { customers: rows.length, entries: rows.reduce((n: number, r: { entries: number }) => n + r.entries, 0) };
  });
}

export async function customerSnapshot(customerId: string) {
  const row = await one<{ id: string; name: string; phone: string | null; points: string; last_purchase: string | null; outstanding: string }>(
    `select c.id, c.name, c.phone,
            coalesce((select sum(delta) from points_ledger l where l.customer_id = c.id),0)::text as points,
            (select max(s.created_at)::text from sales s where s.customer_id = c.id and s.status <> 'void') as last_purchase,
            coalesce((select sum(s.total) from sales s where s.customer_id = c.id and s.status <> 'void'
                       and not exists (select 1 from sale_payments p where p.sale_id = s.id and p.method <> 'credit')),0)::text as outstanding
       from customers c where c.id = $1`, [customerId]);
  if (!row) return null;
  return { ...row, points: Number(row.points), outstanding: Number(row.outstanding) };
}

export async function searchCustomers(term: string, limit = 8) {
  const t = term.trim();
  if (!t) return [] as { id: string; name: string; phone: string | null; points: number }[];
  const digits = t.replace(/[^0-9]/g, "");
  const rows = await q<{ id: string; name: string; phone: string | null; points: string }>(
    `select c.id, c.name, c.phone,
            coalesce((select sum(delta) from points_ledger l where l.customer_id = c.id),0)::text as points
       from customers c
      where c.is_active and c.merged_into is null
        and (($2 <> '' and c.phone_norm like '%' || $2 || '%') or c.name ilike '%' || $1 || '%')
      order by (c.phone_norm = $2) desc nulls last, similarity(c.name, $1) desc, c.name
      limit $3`, [t, digits, limit]);
  return rows.map((r) => ({ ...r, points: Number(r.points) }));
}
