"use client";

import { useState } from "react";
import { fmtDateTime } from "@/lib/dates";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Row = {
  id: string; ref_id: string; status: string; attempts: number; last_error: string | null;
  external_id: string | null; created_at: string; sent_at: string | null; serial_no: number | null; total: string | null;
};
type Channel = {
  channel: "einvoice" | "tracking"; mode: string; queued: number; sent: number; failed: number;
  latest: Row[]; lastRun: { mode: string; sent: number; failed: number; note: string | null; started_at: string } | null;
};

const MODES = ["off", "sandbox", "live"] as const;

export function IntegrationPanel({ locale, initial, canManage }: { locale: Locale; initial: Channel[]; canManage: boolean }) {
  const [channels, setChannels] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function post(channel: string, action: "mode" | "drain", mode?: string) {
    setBusy(channel + action);
    setMsg(null);
    try {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, action, mode }),
      });
      const json = await res.json();
      if (!res.ok) { setMsg(t(locale, "error_generic")); return; }
      setChannels(json.channels ?? channels);
      if (action === "drain" && json.result) {
        setMsg(`${t(locale, "integration_sent")} ${json.result.sent} · ${t(locale, "integration_remaining")} ${json.result.remaining}`);
      }
    } catch {
      setMsg(t(locale, "error_generic"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {channels.map((c) => {
        const title = c.channel === "einvoice" ? t(locale, "integration_einvoice") : t(locale, "integration_tracking");
        return (
          <section key={c.channel} className="card card-pad min-w-0" data-testid={`integration-${c.channel}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="h2">{title}</h2>
                <p className="text-xs text-muted">{t(locale, `integration_${c.channel}_hint` as any)}</p>
              </div>
              <span className={c.mode === "off" ? "badge-warn" : c.mode === "live" ? "badge-ok" : "badge-ok"}>
                {t(locale, `integration_mode_${c.mode}` as any)}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-line py-2">
                <div className="text-lg font-semibold tabular-nums" dir="ltr">{c.queued}</div>
                <div className="text-[11px] text-muted">{t(locale, "integration_queued")}</div>
              </div>
              <div className="rounded-lg border border-line py-2">
                <div className="text-lg font-semibold tabular-nums" dir="ltr">{c.sent}</div>
                <div className="text-[11px] text-muted">{t(locale, "integration_done")}</div>
              </div>
              <div className="rounded-lg border border-line py-2">
                <div className={`text-lg font-semibold tabular-nums ${c.failed ? "text-danger" : ""}`} dir="ltr">{c.failed}</div>
                <div className="text-[11px] text-muted">{t(locale, "integration_failed")}</div>
              </div>
            </div>

            {canManage ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="flex overflow-hidden rounded-lg border border-line" role="group" aria-label={title}>
                  {MODES.map((m) => (
                    <button
                      key={m}
                      className={`btn-sm btn border-0 ${c.mode === m ? "bg-accent text-accent-ink" : "bg-surface"}`}
                      disabled={busy !== null}
                      onClick={() => post(c.channel, "mode", m)}
                      data-testid={`integration-${c.channel}-${m}`}
                    >
                      {t(locale, `integration_mode_${m}` as any)}
                    </button>
                  ))}
                </div>
                <button
                  className="btn-primary btn-sm"
                  disabled={busy !== null || c.mode === "off"}
                  onClick={() => post(c.channel, "drain")}
                  data-testid={`integration-${c.channel}-drain`}
                >
                  {busy === c.channel + "drain" ? t(locale, "loading") : t(locale, "integration_send_pending")}
                </button>
              </div>
            ) : null}

            {c.lastRun ? (
              <p className="mt-2 text-[11px] text-muted">
                {t(locale, "integration_last_run")}: <span dir="ltr">{fmtDateTime(c.lastRun.started_at)}</span>
                {" · "}{c.lastRun.sent} {t(locale, "integration_sent")} · {c.lastRun.failed} {t(locale, "integration_failed")}
                {" "}({t(locale, "integration_this_run")})
                {c.lastRun.note ? ` · ${t(locale, "integration_adapter_off")}` : ""}
              </p>
            ) : null}

            {c.latest.length ? (
              <>
                {/* Phone: one block per document, so nothing is clipped. */}
                <ul className="mt-3 divide-y divide-line md:hidden">
                  {c.latest.map((r) => (
                    <li key={r.id} className="py-2.5" data-testid={`integration-row-${r.id}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular-nums" dir="ltr">{r.serial_no ? `#${r.serial_no}` : "—"}</span>
                        <span className={r.status === "sent" ? "badge-ok" : r.status === "failed" ? "badge-bad" : "badge-warn"}>
                          {t(locale, `integration_status_${r.status}` as any)}
                        </span>
                      </div>
                      {r.last_error ? (
                        <div className="mt-1 text-xs text-danger">{t(locale, `integration_err_${r.last_error}` as any) || r.last_error}</div>
                      ) : null}
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-[11px] text-muted">
                        <span dir="ltr" className="font-mono">{r.external_id ?? "—"}</span>
                        <span dir="ltr">{fmtDateTime(r.sent_at ?? r.created_at)}</span>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="table min-w-[520px]">
                    <thead>
                      <tr>
                        <th>{t(locale, "invoice")}</th>
                        <th>{t(locale, "status")}</th>
                        <th>{t(locale, "integration_reference")}</th>
                        <th>{t(locale, "when")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.latest.map((r) => (
                        <tr key={r.id}>
                          <td className="tabular-nums" dir="ltr">{r.serial_no ? `#${r.serial_no}` : "—"}</td>
                          <td>
                            <span className={r.status === "sent" ? "badge-ok" : r.status === "failed" ? "badge-bad" : "badge-warn"}>
                              {t(locale, `integration_status_${r.status}` as any)}
                            </span>
                            {r.last_error ? (
                              <span className="mt-1 block text-[11px] text-muted">
                                {t(locale, `integration_err_${r.last_error}` as any) || r.last_error}
                              </span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap font-mono text-[11px]" dir="ltr">{r.external_id ?? "—"}</td>
                          <td className="whitespace-nowrap text-xs text-muted" dir="ltr">{fmtDateTime(r.sent_at ?? r.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : <p className="mt-3 text-sm text-muted">{t(locale, "empty_checked")}</p>}
          </section>
        );
      })}
      {msg ? <p className="text-sm text-accent lg:col-span-2">{msg}</p> : null}
    </div>
  );
}
