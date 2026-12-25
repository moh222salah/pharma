"use client";
import { useState } from "react";

type Row = { row: number; ok: boolean; error?: string; barcode: string; name: string; batch_no: string; qty: number; cost: number | null; expiry: string | null };

const ERROR: Record<string, string> = {
  no_product: "لا باركود ولا اسم",
  bad_quantity: "الكمية غير صحيحة",
  bad_cost: "التكلفة غير صحيحة",
  bad_date: "التاريخ يجب أن يكون YYYY-MM-DD",
  unknown_product: "الصنف غير موجود في الكتالوج",
};

/** Two ways to open a shelf: a stated quantity for everything at once, or a file with one row per
    batch. Both write a receipt movement, and neither is silent about what it will do. */
export function OpeningStock({ labels }: { labels: Record<string, string> }) {
  const [qty, setQty] = useState("10");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [parsed, setParsed] = useState<Record<string, string>[] | null>(null);
  const [dry, setDry] = useState<{ accepted: number; rejected: number } | null>(null);

  async function openAll() {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/stock/opening", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ quantity: Number(qty), confirm: true }) });
    const j = await res.json();
    setBusy(false);
    setMsg(res.ok ? `${labels.done} · ${j.products}` : `${labels.failed}: ${j.error ?? res.status}`);
  }

  async function readFile(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return;
    const head = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const map: Record<string, number> = {};
    head.forEach((h, i) => { map[h] = i; });
    const data = lines.slice(1).map((l) => {
      const cells = l.split(",");
      return {
        barcode: (cells[map["barcode"]] ?? "").trim(),
        product: (cells[map["product"] ?? map["name"]] ?? "").trim(),
        batch_no: (cells[map["batch_no"] ?? map["batch"]] ?? "").trim(),
        quantity: (cells[map["quantity"] ?? map["qty"]] ?? "").trim(),
        cost: (cells[map["cost"]] ?? "").trim(),
        expiry: (cells[map["expiry"]] ?? "").trim(),
      };
    });
    setParsed(data); setDry(null); setRows(null);
    await send(data, false);
  }

  async function send(data: Record<string, string>[], commit: boolean) {
    setBusy(true);
    const res = await fetch("/api/stock/import", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ rows: data, commit }) });
    const j = await res.json();
    setBusy(false);
    if (res.ok) { setDry({ accepted: j.accepted, rejected: j.rejected }); setRows(j.rows ?? null); if (commit) setMsg(`${labels.done} · ${j.accepted}`); }
    else setMsg(`${labels.failed}: ${j.error ?? res.status}`);
  }

  return (
    <div className="card card-pad" data-testid="opening-stock">
      <h2 className="h2 mb-1">{labels.title}</h2>
      <p className="mb-3 text-[12px] text-muted">{labels.sub}</p>

      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[11px] text-muted" htmlFor="os-qty">{labels.qty}</label>
        <input id="os-qty" className="input h-10 w-24 text-end tabular-nums" inputMode="numeric" value={qty}
               onChange={(e) => setQty(e.target.value)} data-testid="opening-qty" />
        <button type="button" className="btn-primary btn-sm" onClick={openAll} disabled={busy} data-testid="opening-run">
          {labels.open}
        </button>
        <span className="text-[11px] text-muted">{labels.warn}</span>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <label className="btn-ghost btn-sm cursor-pointer">
          {labels.file}
          <input type="file" accept=".csv,text/csv" className="hidden" data-testid="opening-file"
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); }} />
        </label>
        {dry ? (
          <div className="mt-2 text-[12px]" data-testid="opening-dry">
            {labels.dry}: <b>{dry.accepted}</b> · {labels.rejected}: <b>{dry.rejected}</b>
            {dry.rejected > 0 ? (
              <ul className="mt-1 max-h-40 overflow-y-auto text-[11px] text-danger">
                {(rows ?? []).filter((r) => !r.ok).slice(0, 20).map((r) => (
                  <li key={r.row}>#{r.row} · {ERROR[r.error ?? ""] ?? r.error} · {r.barcode || r.name}</li>
                ))}
              </ul>
            ) : null}
            {parsed && dry.accepted > 0 ? (
              <button type="button" className="btn-primary btn-sm mt-2" disabled={busy} data-testid="opening-commit"
                      onClick={() => void send(parsed, true)}>{labels.commit}</button>
            ) : null}
          </div>
        ) : null}
      </div>
      {msg ? <p className="mt-2 text-[12px] text-accent" data-testid="opening-msg">{msg}</p> : null}
    </div>
  );
}
