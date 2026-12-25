"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { fromBase64 } from "@/lib/escpos";
import { sendViaUsb } from "@/lib/receipt-raster";

type Job = {
  id: string; kind: string; ref_type: string | null; ref_id: string | null; status: string;
  attempts: number; reason: string | null; created_at: string; printed_at: string | null;
  payload_len: number; branch_ar: string; branch_en: string; created_by_name: string | null;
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
      if (res.ok) { setMsg(t(locale, "reprint") + " ✓"); setReprintFor(null); setReason(""); router.refresh(); }
      else setMsg(t(locale, "error_generic"));
    } finally { setBusy(false); }
  }

  return (
    <section className="card card-pad">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{locale === "ar" ? "سجل مهام الطباعة" : "Print job history"}</h2><span className="badge-muted">{jobs.length}</span></div>
      {jobs.length ? <div className="table-wrap"><table className="table min-w-[820px]">
        <thead>
          <tr>
            <th>{t(locale, "when")}</th><th>{t(locale, "invoice")}</th><th>{t(locale, "branch")}</th>
            <th>{t(locale, "status")}</th><th className="text-end">{t(locale, "bytes")}</th><th>{t(locale, "actor")}</th><th />
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr key={job.id}>
              <td className="whitespace-nowrap text-xs text-ink/60">{new Date(job.created_at).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB")}</td>
              <td className="font-mono text-xs">
                {job.kind}
                <span className="text-ink/40"> · {job.ref_id?.slice(0, 8) ?? "—"}</span>
                {job.reason ? <span className="block text-[11px] text-amber-700">{job.reason}</span> : null}
              </td>
              <td className="text-ink/60">{locale === "ar" ? job.branch_ar : job.branch_en}</td>
              <td>
                <span className={job.status === "printed" ? "badge-ok" : job.status === "failed" ? "badge-bad" : "badge-warn"}>
                  {t(locale, `job_${job.status}` as any)}
                </span>
              </td>
              <td className="text-end tabular-nums text-ink/60">{job.payload_len}</td>
              <td className="text-ink/60">{job.created_by_name ?? "—"}</td>
              <td className="text-end">
                <div className="flex justify-end gap-1">
                  {job.status === "queued" ? (
                    <>
                      <button className="btn-ghost btn-sm" onClick={() => sendToPrinter(job)} disabled={busy}>{t(locale, "send_to_printer")}</button>
                      <button className="btn-ghost btn-sm" onClick={() => mark(job, "ack")} disabled={busy}>{t(locale, "mark_printed")}</button>
                      <button className="btn-ghost btn-sm" onClick={() => mark(job, "fail")} disabled={busy}>{t(locale, "mark_failed")}</button>
                    </>
                  ) : (
                    <button className="btn-ghost btn-sm" onClick={() => { setReprintFor(job.id); setReason(""); }}>{t(locale, "reprint")}</button>
                  )}
                </div>
                {reprintFor === job.id ? (
                  <div className="mt-1 flex justify-end gap-1">
                    <input className="input w-40 py-1 text-xs" placeholder={t(locale, "reprint_reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
                    <button className="btn-primary btn-sm" onClick={() => reprint(job)} disabled={busy}>{t(locale, "reprint")}</button>
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div> : <div className="rounded-xl border border-dashed border-black/10 px-4 py-10 text-center"><p className="muted">{t(locale, "no_data")}</p></div>}
      {msg ? <p className="feedback-banner mt-3 text-sm" role="status" aria-live="polite">{msg}</p> : null}
    </section>
  );
}
