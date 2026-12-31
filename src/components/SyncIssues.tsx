"use client";

import { useCallback, useEffect, useState } from "react";
import { discardOp, retryOp, unsentOps, type StuckOp } from "@/lib/offline";
import { flushOutbox } from "@/lib/sync-client";
import type { Locale } from "@/lib/types";

const KIND: Record<string, [string, string]> = {
  sale: ["بيع", "Sale"], return: ["مرتجع", "Return"],
  "cash.move": ["حركة خزينة", "Cash move"], "shift.close": ["إقفال وردية", "Shift close"],
};

const REASON: Record<string, [string, string]> = {
  no_open_shift: ["لا توجد وردية مفتوحة. افتح وردية ثم أعد الإرسال", "No open shift. Open one, then resend"],
  shift_not_open: ["الوردية مقفولة. افتح وردية ثم أعد الإرسال", "The shift is closed. Open one, then resend"],
  total_mismatch: ["إجمالي الفاتورة غير مطابق للأصناف", "The invoice total does not match its items"],
  bad_discount: ["الخصم أكبر من الفاتورة", "The discount is larger than the invoice"],
  payment_short: ["المدفوع أقل من الإجمالي", "The amount paid is less than the total"],
  product_not_found: ["صنف في الفاتورة غير موجود", "An item on the invoice no longer exists"],
  price_mismatch: ["السعر اتغير على السيرفر", "The price changed on the server"],
  insufficient_stock: ["الرصيد لا يكفي. أضف رصيد ثم أعد الإرسال", "Not enough stock. Add stock, then resend"],
  batch_expired: ["التشغيلة منتهية الصلاحية", "The batch has expired"],
  batch_not_found: ["التشغيلة غير موجودة", "The batch no longer exists"],
  controlled_needs_approval: ["صنف رقابي يحتاج موافقة", "Controlled item needs approval"],
  batch_choice_forbidden: ["اضغط أعد الإرسال لتسجيلها", "Press resend to record it"],
  branch_forbidden: ["ليس لك صلاحية على هذا الفرع", "You cannot sell for this branch"],
  controlled_forbidden: ["صنف مراقب — صرفه لصيدلي فقط", "A controlled item — only a pharmacist may dispense it"],
  prescription_forbidden: ["تسجيل الوصفة مش من صلاحية هذا الدور", "Recording a prescription is not this role's permission"],
  forbidden: ["مش من صلاحية هذا الدور", "Not this role's permission"],
  sale_not_found_yet: ["ينتظر وصول البيعة الأصلية", "Waiting for the original sale"],
  server_error: ["خطأ في السيرفر، ستعاد المحاولة", "Server error, will retry"],
};

function reason(code: string, lang: number) {
  const known = REASON[code.split(":")[0]];
  if (!known) return code;
  // A server fault carries the database's own words: without them nobody can tell which fault.
  const detail = code.startsWith("server_error:") ? code.slice("server_error:".length) : "";
  return detail ? `${known[lang]} (${detail})` : known[lang];
}

/** What has not reached the server, why, and what a person can do about it. */
export function SyncIssues({ locale }: { locale: Locale }) {
  const i = locale === "ar" ? 0 : 1;
  const [rows, setRows] = useState<StuckOp[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { unsentOps().then(setRows).catch(() => {}); }, []);

  useEffect(() => {
    load();
    window.addEventListener("pharma:sync", load);
    return () => window.removeEventListener("pharma:sync", load);
  }, [load]);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setNote("");
    try {
      if ((await work()) === "no_shift") setNote(REASON.no_open_shift[i]);
      else await flushOutbox();
    } finally {
      load();
      setBusy(false);
      window.dispatchEvent(new CustomEvent("pharma:queued"));
    }
  }

  if (!rows.length) return null;
  return (
    <div className="mt-2 max-h-64 space-y-2 overflow-y-auto border-t border-line pt-2" data-testid="sync-issues">
      {rows.map((r) => (
        <div key={r.client_id} className="rounded-xl border border-line p-2 text-[12px]">
          <div className="flex justify-between gap-2 font-bold">
            <span>{KIND[r.type]?.[i] ?? r.type}</span>
            {r.total ? <span dir="ltr" className="tabular-nums">{Number(r.total).toFixed(2)}</span> : null}
          </div>
          <p className={r.refused ? "text-danger" : "text-muted"}>
            {!r.error ? (i ? "Not sent yet" : "لم ترسل بعد") : reason(r.error, i)}
          </p>
          <div className="mt-1 flex gap-2">
            <button type="button" className="btn btn-sm min-h-11 flex-1" disabled={busy}
                    onClick={() => act(() => retryOp(r.client_id))}>
              {i ? "Resend" : "أعد الإرسال"}
            </button>
            {r.refused ? (
              <button type="button" className="btn-ghost btn-sm min-h-11" disabled={busy}
                      onClick={() => {
                        if (window.confirm(i ? "Delete this operation? It will never reach the books." : "حذف العملية؟ لن تسجل في الحسابات نهائيا.")) void act(() => discardOp(r.client_id));
                      }}>
                {i ? "Delete" : "حذف"}
              </button>
            ) : null}
          </div>
        </div>
      ))}
      {note ? <p className="text-[12px] font-bold text-danger">{note}</p> : null}
    </div>
  );
}
