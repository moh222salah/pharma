import { q, one } from "@/lib/db";

/**
 * Outbound integrations: the electronic invoice and the pharmaceutical tracking system.
 *
 * The rule that shapes this file: a sale is finished the moment it is committed. Nothing here
 * can fail a sale, delay a receipt, or hold a print job. Each sale drops a row in the queue
 * inside its own transaction, and a separate drain sends them in the order they happened.
 *
 * The owner has not given credentials for either authority, so the live adapter refuses with
 * `missing_config` and the row stays queued. The sandbox adapter exists so the queue, the
 * ordering and the recovery path can be tested end to end without inventing an official
 * receipt number: what it writes is prefixed SBX- and the screen says sandbox.
 */

export type Channel = "einvoice" | "tracking";
export type Mode = "off" | "sandbox" | "live";

export async function channelMode(channel: Channel): Promise<Mode> {
  const row = await one<{ value: { mode?: string } }>(`select value from settings where key = $1`, [channel]);
  const mode = row?.value?.mode;
  return mode === "sandbox" || mode === "live" ? mode : "off";
}

export async function setChannelMode(channel: Channel, mode: Mode) {
  await q(
    `insert into settings (key, value) values ($1, $2) on conflict (org_id, key) do update set value = excluded.value, updated_at = now()`,
    [channel, JSON.stringify({ mode })],
  );
}

/** Queue an invoice for a sale. Called inside the sale's own transaction, so it cannot be lost. */
export async function enqueueInvoice(c: { query: (text: string, values?: unknown[]) => Promise<any> }, saleId: string) {
  const { rows } = await c.query(
    `select s.id, s.serial_no, s.branch_id, s.total::text, s.tax_total::text, s.created_at,
            b.name_ar as branch_ar, b.code as branch_code,
            coalesce(json_agg(json_build_object(
              'name', sl.name_snapshot, 'qty', sl.qty,
              'unit_price', sl.unit_price::text, 'tax_rate', sl.tax_rate::text,
              'tax_amount', sl.tax_amount::text, 'total', sl.line_total::text
            ) order by sl.name_snapshot), '[]') as lines
       from sales s
       join branches b on b.id = s.branch_id
       left join sale_lines sl on sl.sale_id = s.id
      where s.id = $1
      group by s.id, b.name_ar, b.code`,
    [saleId],
  );
  const sale = rows[0];
  if (!sale) return;
  await c.query(
    `insert into integration_queue (channel, ref_type, ref_id, payload)
     values ('einvoice', 'sale', $1, $2)
     on conflict (org_id, channel, ref_type, ref_id) do nothing`,
    [saleId, JSON.stringify(sale)],
  );
  // Tracking follows the same sale: the units that left the shelf, by batch.
  const batches = await c.query(
    `select sl.name_snapshot, sl.qty, bt.batch_no, to_char(bt.expiry_date,'YYYY-MM-DD') as expiry_date,
            p.barcode, p.sku
       from sale_lines sl
       left join batches bt on bt.id = sl.batch_id
       join products p on p.id = sl.product_id
      where sl.sale_id = $1`,
    [saleId],
  );
  await c.query(
    `insert into integration_queue (channel, ref_type, ref_id, payload)
     values ('tracking', 'sale', $1, $2)
     on conflict (org_id, channel, ref_type, ref_id) do nothing`,
    [saleId, JSON.stringify({ sale: sale.serial_no, branch: sale.branch_ar, lines: batches.rows })],
  );
}

type SendResult = { ok: true; external_id: string } | { ok: false; error: string };

async function send(channel: Channel, mode: Mode, payload: any): Promise<SendResult> {
  if (mode === "off") return { ok: false, error: "adapter_off" };
  if (mode === "live") {
    // No credentials from the owner yet, so the honest answer is that this cannot be sent.
    return { ok: false, error: "missing_config" };
  }
  // Sandbox: accepts the document and returns a reference that is visibly not official.
  return { ok: true, external_id: `SBX-${channel === "einvoice" ? "INV" : "TRK"}-${String(payload?.sale ?? payload?.id ?? "").slice(0, 12)}` };
}

export type DrainResult = { channel: Channel; mode: Mode; sent: number; failed: number; remaining: number };

/**
 * Send what is queued, oldest first. A row that fails stays queued for the next run; nothing
 * is skipped ahead, so the authority receives the documents in the order they were issued.
 */
export async function drain(channel: Channel, limit = 50): Promise<DrainResult> {
  const mode = await channelMode(channel);
  const run = await one<{ id: string }>(
    `insert into integration_runs (channel, mode) values ($1,$2) returning id`,
    [channel, mode],
  );
  if (mode === "off") {
    const left = await one<{ n: number }>(
      `select count(*)::int as n from integration_queue where channel = $1 and status in ('queued','failed')`,
      [channel],
    );
    await q(`update integration_runs set finished_at = now(), note = 'adapter_off' where id = $1`, [run!.id]);
    return { channel, mode, sent: 0, failed: 0, remaining: left?.n ?? 0 };
  }

  // A document that already failed is retried in its original place, so the authority still
  // receives the documents in issue order even after an outage.
  const rows = await q<any>(
    `select id, payload, status from integration_queue
      where channel = $1 and status in ('queued','failed')
      order by created_at, id limit $2`,
    [channel, limit],
  );
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const result = await send(channel, mode, row.payload);
    if (result.ok) {
      sent += 1;
      await q(
        `update integration_queue set status = 'sent', attempts = attempts + 1, sent_at = now(),
                external_id = $2, last_error = null where id = $1`,
        [row.id, result.external_id],
      );
    } else {
      failed += 1;
      // Attempted and refused: that is failed, with the reason, not still waiting.
      await q(
        `update integration_queue set status = 'failed', attempts = attempts + 1, last_error = $2 where id = $1`,
        [row.id, result.error],
      );
    }
  }
  await q(`update integration_runs set finished_at = now(), sent = $2, failed = $3 where id = $1`, [run!.id, sent, failed]);
  const left = await one<{ n: number }>(
    `select count(*)::int as n from integration_queue where channel = $1 and status in ('queued','failed')`,
    [channel],
  );
  return { channel, mode, sent, failed, remaining: left?.n ?? 0 };
}
