"use client";

import { useCallback, useEffect, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import { discardOp, retrySale, unsentOps, type StuckOp } from "@/lib/offline";
import { flushOutbox } from "@/lib/sync-client";
import { egp } from "@/lib/money";

/**
 * Every sale the server has not accepted yet, with the reason it gave and the one control that can
 * do something about it. This window opens from the bell and from the strip under the header, and
 * it is reachable from every screen — a sale that is not on the books must never depend on one
 * banner staying on screen. Nothing here is swept: a person retries it or deletes it.
 */
const REASONS: Record<string, { ar: string; en: string }> = {
  shift_not_open: { ar: "الوردية مقفولة — افتح وردية ثم أعد المحاولة", en: "The shift is closed — open a shift, then send it again" },
  no_open_shift: { ar: "لا توجد وردية مفتوحة — افتح وردية ثم أعد المحاولة", en: "No shift is open — open a shift, then send it again" },
  batch_choice_forbidden: { ar: "الجهاز اختار تشغيلة لا تملك صلاحية اختيارها", en: "The device picked a batch this role may not choose" },
  seq_taken: { ar: "رقم العملية مستخدم بالفعل — إعادة المحاولة تعطيه رقماً جديداً", en: "The operation number is already used — a retry gives it a new one" },
  branch_forbidden: { ar: "هذا الفرع غير متاح لهذا المستخدم", en: "This branch is not open to this user" },
  total_mismatch: { ar: "إجمالي الفاتورة غير مطابق للأصناف", en: "The invoice total does not match its items" },
  bad_discount: { ar: "الخصم أكبر من الفاتورة", en: "The discount is larger than the invoice" },
  payment_short: { ar: "المدفوع أقل من الإجمالي", en: "The amount paid is less than the total" },
  price_mismatch: { ar: "سعر صنف تغيّر على السيرفر", en: "A price changed on the server" },
  price_changed: { ar: "سعر صنف تغيّر على السيرفر", en: "A price changed on the server" },
  batch_not_found: { ar: "التشغيلة المختارة غير موجودة على السيرفر", en: "The chosen batch is not on the server" },
  batch_expired: { ar: "التشغيلة المختارة منتهية الصلاحية", en: "The chosen batch has expired" },
  controlled_needs_approval: { ar: "صنف مراقب يحتاج موافقة الصرف", en: "A controlled item needs a dispense approval" },
  sale_not_found_yet: { ar: "الفاتورة الأصلية لم تصل بعد", en: "The original sale has not arrived yet" },
  direct_sale_forbidden: { ar: "البيع المباشر للمالك أو الإدارة أو مدير الفرع فقط", en: "A direct sale is for the owner, an admin or a branch manager only" },
  controlled_forbidden: { ar: "صنف مراقب — صرفه لصيدلي فقط", en: "A controlled item — only a pharmacist may dispense it" },
  prescription_forbidden: { ar: "تسجيل الوصفة مش من صلاحية هذا الدور", en: "Recording a prescription is not this role's permission" },
  forbidden: { ar: "مش من صلاحية هذا الدور", en: "Not this role's permission" },
  insufficient_stock: { ar: "الرصيد على السيرفر أقل من المطلوب", en: "The server has less stock than the sale needs" },
  product_not_found: { ar: "صنف في الفاتورة غير موجود على السيرفر", en: "An item on the sale is not on the server" },
  network: { ar: "الاتصال انقطع أثناء الإرسال", en: "The connection dropped while sending" },
  payment_method_unsupported: { ar: "طريقة الدفع غير مدعومة — اختر طريقة أخرى", en: "That payment method is not supported — choose another" },
  in_flight: { ar: "قيد الإرسال الآن", en: "Being sent right now" },
};

function reason(code: string | undefined, locale: Locale) {
  // A refusal can carry its detail after a colon (insufficient_stock:3, batch_expired:<id>); the
  // sentence is chosen by the code itself.
  const key = (code ?? "").replace(/^exception:/, "").split(":")[0];
  const hit = REASONS[key];
  if (hit) return hit[locale];
  return locale === "ar" ? "رفضها السيرفر — أعد المحاولة" : "The server refused it — try again";
}

export function UnsentSheet({ locale }: { locale: Locale }) {
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<StuckOp[]>([]);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => { setRows(await unsentOps()); }, []);

  useEffect(() => {
    const onOpen = () => { setNote(""); setOpen(true); void load(); };
    window.addEventListener("pharma:unsent", onOpen);
    return () => window.removeEventListener("pharma:unsent", onOpen);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const retry = async (row: StuckOp) => {
    setBusy(row.client_id); setNote("");
    try {
      const answer = await retrySale(row.client_id);
      if (answer === "no_shift") {
        setNote(ar ? "لا توجد وردية مفتوحة على هذا الفرع — افتح وردية ثم أعد المحاولة" : "No shift is open on this branch — open one, then send it again");
      } else {
        await flushOutbox();
        window.dispatchEvent(new CustomEvent("pharma:sync"));
      }
      await load();
    } finally { setBusy(""); }
  };

  const retryAll = async () => {
    setBusy("all"); setNote("");
    try {
      let blocked = false;
      for (const row of rows) {
        const answer = await retrySale(row.client_id);
        if (answer === "no_shift") blocked = true;
      }
      await flushOutbox();
      window.dispatchEvent(new CustomEvent("pharma:sync"));
      if (blocked) setNote(ar ? "لا توجد وردية مفتوحة على هذا الفرع — افتح وردية ثم أعد المحاولة" : "No shift is open on this branch — open one, then send it again");
      await load();
    } finally { setBusy(""); }
  };

  const drop = async (row: StuckOp) => {
    setBusy(row.client_id);
    try { await discardOp(row.client_id); await load(); window.dispatchEvent(new CustomEvent("pharma:sync")); }
    finally { setBusy(""); }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-slate-950/55 p-3 backdrop-blur-sm"
         onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="w-full max-w-xl overflow-hidden rounded-[22px] border border-line bg-surface shadow-2xl" role="dialog" aria-modal="true"
           aria-label={ar ? "عمليات لم تُسجّل على السيرفر" : "Operations not recorded on the server"}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h3 className="text-sm font-extrabold text-ink">{ar ? "عمليات لم تُسجّل على السيرفر" : "Not recorded on the server"}</h3>
            <p className="mt-0.5 text-[11px] text-muted">{ar ? "محفوظة على هذا الجهاز حتى تُرسل أو تحذفها بنفسك" : "Kept on this device until it is sent, or you delete it"}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2 text-muted"
                  aria-label={ar ? "إغلاق" : "Close"}>×</button>
        </div>
        <div className="max-h-[54vh] space-y-2 overflow-y-auto p-3">
          {rows.map((row) => (
            <div key={row.client_id} className="rounded-xl border border-line p-3">
              <div className="flex items-baseline justify-between gap-3">
                <b className="text-[12.5px] text-ink">{row.type === "sale" ? (ar ? "فاتورة بيع" : "Sale") : (ar ? "مرتجع" : "Return")}</b>
                <span className="text-[12px] font-extrabold text-ink" dir="ltr">
                  {row.total ? egp(row.total) : ""}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] text-muted">{reason(row.error, ar ? "ar" : "en")}</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" disabled={busy === row.client_id} onClick={() => void retry(row)}
                        className="min-h-11 rounded-lg bg-accent px-3 text-[11.5px] font-bold text-white disabled:opacity-50">
                  {ar ? "إعادة المحاولة" : "Send again"}
                </button>
                <button type="button" disabled={busy === row.client_id} onClick={() => void drop(row)}
                        className="min-h-11 rounded-lg border border-line px-3 text-[11.5px] font-bold text-ink disabled:opacity-50">
                  {ar ? "حذف من الجهاز" : "Delete from this device"}
                </button>
              </div>
            </div>
          ))}
          {!rows.length ? <p className="py-6 text-center text-[12px] text-muted">{ar ? "لا شيء بانتظار الإرسال" : "Nothing is waiting to be sent"}</p> : null}
          {note ? <p className="rounded-lg bg-surface-2 px-3 py-2 text-[11.5px] font-semibold text-ink">{note}</p> : null}
        </div>
        {rows.length ? (
          <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-3">
            <span className="text-[11px] text-muted">{rows.length}</span>
            <button type="button" disabled={busy === "all"} onClick={() => void retryAll()}
                    className="min-h-11 rounded-lg bg-accent px-4 text-[12px] font-extrabold text-white disabled:opacity-50">
              {ar ? "إعادة المحاولة للكل" : "Send them all again"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
