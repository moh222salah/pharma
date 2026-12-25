"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { egp } from "@/lib/money";
import { listShiftReceipts, queueShiftClose } from "@/lib/offline";
import type { Locale } from "@/lib/types";

export function ShiftPanel({ locale, openShiftId, openingCash, otherOpen }: {
  locale: Locale; openShiftId: string | null; openingCash: string;
  // An open shift that belongs to someone else. Without it the panel said "no open shift for
  // you" directly above a card showing an open shift, which reads as the screen arguing.
  otherOpen?: { name: string; branch: string } | null;
}) {
  const router = useRouter();
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<{ expected: number; counted: number; variance: number; receiptNumbers: string[] } | null>(null);
  const [offlineClosed, setOfflineClosed] = useState(false);
  const [offlineReceiptNumbers, setOfflineReceiptNumbers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function close() {
    setBusy(true);
    try {
      const res = await fetch("/api/shifts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", counted_cash: Number(counted) || 0, notes }),
      });
      if (res.ok) {
        const data = await res.json();
        setResult({ expected: data.expected, counted: data.counted, variance: data.variance, receiptNumbers: Array.isArray(data.receipt_numbers) ? data.receipt_numbers : [] });
        router.refresh();
      } else if (res.status >= 500) {
        // The service worker answers 503 when there is no network: queue the close.
        await queueShiftClose({ client_id: crypto.randomUUID(), action: "close", counted_cash: Number(counted) || 0, notes });
        setOfflineReceiptNumbers(openShiftId ? await listShiftReceipts(openShiftId) : []);
        setOfflineClosed(true);
      } else {
        setMsg(t(locale, "error_generic"));
      }
    } catch {
      // No network: the close is recorded on the device and pushed with the queue.
      await queueShiftClose({ client_id: crypto.randomUUID(), action: "close", counted_cash: Number(counted) || 0, notes });
      setOfflineReceiptNumbers(openShiftId ? await listShiftReceipts(openShiftId) : []);
      setOfflineClosed(true);
    } finally { setBusy(false); }
  }

  if (offlineClosed) {
    return (
      <div className="card card-pad">
        <div className="badge-ok">{t(locale, "shift_closed")}</div>
        <p className="mt-2 text-sm text-muted">{t(locale, "shift_closed_offline")}</p>
        <div className="mt-2 text-xs">{t(locale, "receipt_numbers")} · {offlineReceiptNumbers.length}<div dir="ltr" className="mt-1 break-words font-mono text-[10px] text-muted">{offlineReceiptNumbers.join(" · ") || "—"}</div></div>
      </div>
    );
  }

  if (!openShiftId) {
    return (
      <div className="card card-pad">
        <p className="muted">{t(locale, "no_shift_for_you")}</p>
        {otherOpen ? (
          <p className="mt-1 text-sm">
            {t(locale, "shift_other_open")}: <b>{otherOpen.name}</b> · {otherOpen.branch}
            <span className="mt-1 block text-xs text-muted">{t(locale, "shift_other_open_hint")}</span>
          </p>
        ) : null}
        {otherOpen ? null : <p className="mt-1 text-xs text-muted">{t(locale, "no_shift_warning")}</p>}
      </div>
    );
  }

  return (
    <div className="card card-pad">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <div className="label">{t(locale, "opening_cash")}</div>
          <div className="text-lg font-semibold tabular-nums">{egp(openingCash, locale)}</div>
        </div>
        <div className="min-w-[160px] flex-1">
          <label className="label">{t(locale, "counted_cash")}</label>
          <input aria-label={t(locale, "counted_cash")} className="input" inputMode="decimal" data-testid="shift-counted" value={counted} onChange={(e) => setCounted(e.target.value)} />
        </div>
        <div className="min-w-[200px] flex-1">
          <label className="label">{t(locale, "return_reason")}</label>
          <input aria-label={t(locale, "return_reason")} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <button className="btn-primary" data-testid="shift-close" onClick={close} disabled={busy}>{t(locale, "close_shift")}</button>
      </div>
      {result ? (
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <div>{t(locale, "expected_cash")}: <b className="tabular-nums">{egp(result.expected, locale)}</b></div>
          <div>{t(locale, "counted_cash")}: <b className="tabular-nums">{egp(result.counted, locale)}</b></div>
          <div>{t(locale, "variance")}: <b className={`tabular-nums ${result.variance < 0 ? "text-danger" : "text-accent"}`}>{egp(result.variance, locale)}</b></div>
          <div className="sm:col-span-3">{t(locale, "receipt_numbers")}: <b className="tabular-nums">{result.receiptNumbers.length}</b><div dir="ltr" className="mt-1 break-words font-mono text-[10px] text-muted">{result.receiptNumbers.join(" · ") || "—"}</div></div>
        </div>
      ) : null}
    </div>
  );
}
