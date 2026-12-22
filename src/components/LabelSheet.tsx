"use client";

import { useMemo, useState } from "react";
import { t, type Dict, type Locale } from "@/lib/i18n";
import { egp } from "@/lib/money";
import { barcodeSvg } from "@/lib/barcode";
import { fmtDate } from "@/lib/dates";

type Label = {
  id: string;
  product: string;
  code: string;
  price: number;
  expiry: string;
  batch: string;
  note?: string | null;
};

export function LabelSheet({ locale, labels }: { locale: Locale; labels: Label[] }) {
  const key = (k: keyof Dict) => t(locale, k);
  const [pick, setPick] = useState(labels[0]?.id ?? "");
  const [count, setCount] = useState(6);
  const chosen = labels.find((l) => l.id === pick);

  const sheet = useMemo(() => {
    if (!chosen) return [];
    const svg = barcodeSvg(`${chosen.code}|${chosen.batch}|${chosen.expiry}`, { module: 4 });
    return Array.from({ length: Math.min(Math.max(count, 1), 60) }, () => ({ ...chosen, svg }));
  }, [chosen, count]);

  if (!labels.length) return <p className="muted">{key("empty_checked")}</p>;

  return (
    <div className="space-y-4">
      <div className="card card-pad flex flex-wrap items-end gap-2 print:hidden">
        <div className="min-w-[260px] flex-1">
          <label className="label">{key("batch")}</label>
          <select aria-label={key("batch")} className="input" value={pick} onChange={(e) => setPick(e.target.value)} data-testid="label-batch">
            {labels.map((l) => (
              <option key={l.id} value={l.id}>{l.product} · {l.batch} · {fmtDate(l.expiry)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{key("amount")}</label>
          <input aria-label={key("amount")} className="input w-20 text-end" inputMode="numeric" value={count} data-testid="label-count"
                 onChange={(e) => setCount(Number(e.target.value) || 1)} />
        </div>
        <button className="btn-primary" onClick={() => window.print()} data-testid="label-print">{key("print_labels")}</button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3" data-testid="label-sheet">
        {sheet.map((l, i) => (
          <div key={i} className="rounded-lg border border-line bg-surface p-2 text-center">
            <div className="truncate text-[12px] font-semibold">{l.product}</div>
            <div className="mt-0.5 text-[11px] text-muted">{egp(l.price, locale)} · {fmtDate(l.expiry)}</div>
            <div className="mt-1" dangerouslySetInnerHTML={{ __html: l.svg }} />
            <div className="mt-0.5 font-mono text-[10px] tracking-wider">{l.code}</div>
            {l.note ? <div className="text-[10px] text-muted">{l.note}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
