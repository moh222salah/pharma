"use client";

import { useState } from "react";
import { printKindLabel } from "@/lib/labels";
import { fmtDateTime } from "@/lib/dates";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { fromBase64 } from "@/lib/escpos";
import { sendViaUsb } from "@/lib/receipt-raster";

type Job = {
  id: string; kind: string; ref_type: string | null; ref_id: string | null; status: string;
  queue_no?: string | number; sale_serial?: string | number;
  attempts: number; reason: string | null; created_at: string; printed_at: string | null;
  payload_len: number; branch_ar: string; created_by_name: string | null;
};

export function PrintQueue({ locale, jobs, branchId }: { locale: Locale; jobs: Job[]; branchId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [reprintFor, setReprintFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function fetchPayload(id: string): Promise<string | null> {
    const res = await fetch(`/api/print/jobs?id=${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return data.job?.payload ?? null;
  }

  async function sendToPrinter(job: Job) {
    setBusy(true); setMsg(null);
    try {
      const payload = await fetchPayload(job.id);
      if (!payload) { setMsg(t(locale, "error_generic")); return; }
      const okUsb = await sendViaUsb(fromBase64(payload));
      if (!okUsb) { setMsg(t(locale, "print_no_printer")); return; }
      await fetch(`/api/print/jobs/${job.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ack" }),
      });
      setMsg(t(locale, "printed_ok"));
      router.refresh();
    } finally { setBusy(false); }
  }

  async function mark(job: Job, action: "ack" | "fail") {
    setBusy(true);
    try {
      await fetch(`/api/print/jobs/${job.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, error: action === "fail" ? "printer_error" : undefined }),
      });
      router.refresh();
    } finally { setBusy(false); }
  }

  async function reprint(job: Job) {
    if (!reason.trim()) { setMsg(t(locale, "reprint_reason")); return; }
    setBusy(true);
    try {
      const payload = await fetchPayload(job.id);
      if (!payload) return;
      const res = await fetch("/api/print/jobs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: branchId, kind: "reprint", ref_type: job.ref_type, ref_id: job.ref_id,
          payload, reason: reason.trim(),
        }),
      });
      if (res.ok) { setMsg(t(locale, "reprint_action") + " ✓"); setReprintFor(null); setReason(""); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  return (
    <>
    <div className="space-y-2 md:hidden" data-list="print">
      {jobs.map((job) => (
        <div key={job.id} className="card p-3" data-row>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium">{printKindLabel(locale, job.kind)}</div>
              <div className="mt-0.5 text-[11px] text-muted" dir="ltr">{fmtDateTime(job.created_at)}</div>
              <div className="text-[11px] text-muted">{job.branch_ar}</div>
            </div>
            <span className={job.status === "printed" ? "badge-ok" : job.status === "failed" ? "badge-bad" : "badge-warn"}>
              {t(locale, `job_${job.status}` as any)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              {t(locale, "job_number")} <span dir="ltr">{job.queue_no ?? "—"}</span>
              {job.sale_serial ? <span> · {t(locale, "invoice")} <span dir="ltr">#{job.sale_serial}</span></span> : null}
            </span>
            <button className="btn-ghost btn-sm" onClick={() => { setReprintFor(job.id); setReason(""); }}>{t(locale, "reprint_action")}</button>
          </div>
        </div>
      ))}
    </div>
    <div className="card hidden overflow-x-auto md:block">
      <table className="table min-w-[820px]">
        <thead>
          <tr>
            <th>{t(locale, "when")}</th><th>{t(locale, "invoice")}</th><th>{t(locale, "branch")}</th>
            <th>{t(locale, "status")}</th><th className="text-end">{t(locale, "bytes")}</th><th>{t(locale, "actor")}</th><th />
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id}>
              <td className="whitespace-nowrap text-xs text-muted" dir="ltr">{fmtDateTime(job.created_at)}</td>
              <td className="font-mono text-xs">
                {printKindLabel(locale, job.kind)}
                <span className="text-muted"> · {t(locale, "job_number")} <span dir="ltr">{job.queue_no ?? "—"}</span></span>
                {job.sale_serial ? <span className="text-muted"> · {t(locale, "invoice")} <span dir="ltr">#{job.sale_serial}</span></span> : null}
                {job.reason ? <span className="block text-[11px] text-warn">{job.reason}</span> : null}
              </td>
              <td className="text-muted">{job.branch_ar}</td>
              <td>
                <span className={job.status === "printed" ? "badge-ok" : job.status === "failed" ? "badge-bad" : "badge-warn"}>
                  {t(locale, `job_${job.status}` as any)}
                </span>
              </td>
              <td className="text-end tabular-nums text-muted">{job.payload_len}</td>
              <td className="text-muted">{job.created_by_name ?? "—"}</td>
              <td className="text-end">
                <div className="flex justify-end gap-1">
                  {job.status === "queued" ? (
                    <>
                      <button className="btn-ghost btn-sm" onClick={() => sendToPrinter(job)} disabled={busy}>{t(locale, "send_to_printer")}</button>
                      <button className="btn-ghost btn-sm" onClick={() => mark(job, "ack")} disabled={busy}>{t(locale, "mark_printed")}</button>
                      <button className="btn-ghost btn-sm" onClick={() => mark(job, "fail")} disabled={busy}>{t(locale, "mark_failed")}</button>
                    </>
                  ) : (
                    <button className="btn-ghost btn-sm" onClick={() => { setReprintFor(job.id); setReason(""); }}>{t(locale, "reprint_action")}</button>
                  )}
                </div>
                {reprintFor === job.id ? (
                  <div className="mt-1 flex justify-end gap-1">
                    <input className="input w-40 py-1 text-xs" placeholder={t(locale, "reprint_reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
                    <button className="btn-primary btn-sm" onClick={() => reprint(job)} disabled={busy}>{t(locale, "reprint_action")}</button>
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {msg ? <p className="p-3 text-sm text-accent">{msg}</p> : null}
    </div>
    </>
  );
}
